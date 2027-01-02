import { prisma } from "@/lib/prisma";
import {
  buildAdaptiveIntakeSystemPrompt,
  buildAdaptiveIntakeUserPrompt,
} from "@/lib/ai/adaptive-intake-prompts";
import {
  getDefendantIntakeQuestions,
  getIntakeQuestionsForClaims,
} from "@/lib/legal/intake-requirements";
import { persistSuggestedFacts } from "@/lib/adaptive-intake/persist-suggested-facts";
import { persistSuggestedTimelineEntries } from "@/lib/adaptive-intake/persist-suggested-timeline";
import { resolveOrgAiProvider } from "@/lib/drafting/resolve-ai-provider";
import type { ChatMessage, IAiProvider } from "@/lib/ai/provider";
import {
  generateAdaptiveCompletion,
  parseOrRetryAdaptiveTurn,
  type AdaptiveStreamCallbacks,
} from "@/lib/adaptive-intake/stream-adaptive-completion";
import { resolveAdaptiveTurnState } from "@/lib/adaptive-intake/resolve-turn-state";
import { buildIntakeTranscript } from "@/lib/client-intake/transcript";
import type { ClientIntakeKindValue } from "@/lib/client-intake/intake-kind";

type SessionMessage = { role: "user" | "assistant" | "system"; content: string };

export async function getOrCreateIntakeSession(caseId: string) {
  const existing = await prisma.intakeSession.findUnique({ where: { caseId } });
  if (existing) return existing;
  return prisma.intakeSession.create({
    data: { caseId, messages: [], phase: "active" },
  });
}

export async function runAdaptiveIntakeTurn(
  caseId: string,
  organizationId: string,
  input: { narrative?: string; answer?: { questionId: string; answer: string } },
  options?: {
    getProvider?: (organizationId: string) => Promise<IAiProvider>;
    streamCallbacks?: AdaptiveStreamCallbacks;
    intakeKind?: ClientIntakeKindValue;
    signal?: AbortSignal;
  },
) {
  const signal = options?.signal;
  if (signal?.aborted) {
    const err = new Error("Turn interrupted.");
    err.name = "AbortError";
    throw err;
  }

  const [caseData, session, provider] = await Promise.all([
    prisma.case.findFirst({
      where: { id: caseId, organizationId },
      select: {
        id: true,
        title: true,
        jurisdiction: true,
        partyRole: true,
        plaintiff: true,
        defendant: true,
        opposingParty: true,
        claims: { select: { claimType: true } },
        facts: { select: { statement: true }, take: 30 },
        damages: { select: { category: true, amount: true, description: true }, take: 15 },
        evidence: { select: { title: true, type: true }, take: 20 },
      },
    }),
    getOrCreateIntakeSession(caseId),
    options?.getProvider
      ? options.getProvider(organizationId)
      : resolveOrgAiProvider(organizationId),
  ]);
  if (!caseData) throw new Error("Case not found");

  const messages = [...((session.messages as SessionMessage[]) ?? [])];
  const coverage = (session.coverage as { answeredQuestionIds?: string[] }) ?? {};
  const answeredIds = [...(coverage.answeredQuestionIds ?? [])];
  const priorPendingQuestions =
    (session.pendingQuestions as Array<{ id: string; prompt: string }> | null) ?? [];

  const claimTypes = caseData.claims.map((c) => c.claimType);
  const catalog =
    caseData.partyRole === "DEFENDANT"
      ? getDefendantIntakeQuestions()
      : getIntakeQuestionsForClaims(claimTypes);

  const pendingQuestionId = input.answer?.questionId ?? null;
  if (input.answer) {
    const question =
      priorPendingQuestions.find((q) => q.id === input.answer!.questionId) ??
      catalog.find((q) => q.id === input.answer!.questionId);
    messages.push({
      role: "user",
      content: `Q (${input.answer.questionId}): ${question?.prompt ?? input.answer.questionId}\nA: ${input.answer.answer}`,
    });
  }

  const narrative =
    input.narrative ??
    messages
      .find((m) => m.role === "user" && m.content.startsWith("Narrative:"))
      ?.content?.replace(/^Narrative:\s*/, "") ??
    caseData.facts.map((f) => f.statement).join(" ");

  if (input.narrative) {
    messages.push({ role: "user", content: `Narrative: ${input.narrative}` });
  }

  const knownParties = [
    caseData.plaintiff?.trim() ? `Plaintiff: ${caseData.plaintiff.trim()}` : null,
    caseData.defendant?.trim() ? `Defendant: ${caseData.defendant.trim()}` : null,
    caseData.opposingParty?.trim() &&
    caseData.opposingParty.trim() !== caseData.defendant?.trim()
      ? `Opposing party: ${caseData.opposingParty.trim()}`
      : null,
  ].filter((item): item is string => Boolean(item));

  const knownFacts = [
    ...caseData.facts.map((f) => f.statement.trim()).filter(Boolean),
    ...caseData.damages.map(
      (d) =>
        `Damage (${d.category}): $${d.amount}${d.description?.trim() ? ` — ${d.description.trim()}` : ""}`,
    ),
  ];

  const uploadedDocuments = caseData.evidence
    .map((e) => (e.title?.trim() ? `${e.title.trim()} (${e.type})` : null))
    .filter((item): item is string => Boolean(item));

  const promptMessages: ChatMessage[] = [
    {
      role: "system",
      content: buildAdaptiveIntakeSystemPrompt(
        caseData.partyRole,
        options?.intakeKind ?? "CLIENT",
      ),
    },
    {
      role: "user",
      content: buildAdaptiveIntakeUserPrompt({
        caseTitle: caseData.title,
        jurisdiction: caseData.jurisdiction,
        claimTypes,
        narrative,
        priorMessages: messages,
        questionCatalog: catalog,
        answeredIds,
        knownParties,
        knownFacts,
        uploadedDocuments,
      }),
    },
  ];
  const completionOptions = { temperature: 0.3, maxTokens: 4096, signal };

  const result = await generateAdaptiveCompletion(
    provider,
    promptMessages,
    completionOptions,
    options?.streamCallbacks,
  );

  const parsed = await parseOrRetryAdaptiveTurn({
    provider,
    messages: promptMessages,
    options: completionOptions,
    rawContent: result.content,
  });

  if (signal?.aborted) {
    const err = new Error("Turn interrupted.");
    err.name = "AbortError";
    throw err;
  }

  const {
    complete,
    nextQuestions,
    nextCoverage,
    assistantMessage,
    spokenMessage,
  } = resolveAdaptiveTurnState({
    parsed,
    catalog,
    answeredIds,
    pendingQuestionId,
  });

  messages.push({ role: "assistant", content: assistantMessage });

  const phase = complete ? "complete" : "active";
  const [updated] = await Promise.all([
    prisma.intakeSession.update({
      where: { caseId },
      data: {
        messages,
        pendingQuestions: nextQuestions,
        coverage: nextCoverage,
        phase,
      },
    }),
    parsed.suggestedFacts?.length
      ? persistSuggestedFacts(caseId, parsed.suggestedFacts)
      : Promise.resolve(),
    parsed.suggestedTimeline?.length
      ? persistSuggestedTimelineEntries(caseId, parsed.suggestedTimeline)
      : Promise.resolve(),
  ]);

  return {
    session: updated,
    complete,
    nextQuestions,
    evidenceRequests: parsed.evidenceRequests ?? [],
    assistantMessage,
    spokenMessage,
    transcript: buildIntakeTranscript(messages),
  };
}
