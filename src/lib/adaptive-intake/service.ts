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
import type { IAiProvider } from "@/lib/ai/provider";
import {
  generateAdaptiveCompletion,
  parseOrRetryAdaptiveTurn,
  type AdaptiveStreamCallbacks,
} from "@/lib/adaptive-intake/stream-adaptive-completion";
import { resolveAdaptiveTurnState } from "@/lib/adaptive-intake/resolve-turn-state";
import { buildIntakeTranscript } from "@/lib/client-intake/transcript";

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
  },
) {
  const [caseData, session, provider] = await Promise.all([
    prisma.case.findFirst({
      where: { id: caseId, organizationId },
      select: {
        id: true,
        title: true,
        jurisdiction: true,
        partyRole: true,
        claims: { select: { claimType: true } },
        facts: { select: { statement: true } },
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

  const claimTypes = caseData.claims.map((c) => c.claimType);
  const catalog =
    caseData.partyRole === "DEFENDANT"
      ? getDefendantIntakeQuestions()
      : getIntakeQuestionsForClaims(claimTypes);

  if (input.answer) {
    const question = catalog.find((q) => q.id === input.answer!.questionId);
    messages.push({
      role: "user",
      content: `Q (${input.answer.questionId}): ${question?.prompt ?? input.answer.questionId}\nA: ${input.answer.answer}`,
    });
    if (!answeredIds.includes(input.answer.questionId)) {
      answeredIds.push(input.answer.questionId);
    }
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

  const adaptiveMessages = [
    {
      role: "system" as const,
      content: buildAdaptiveIntakeSystemPrompt(caseData.partyRole),
    },
    {
      role: "user" as const,
      content: buildAdaptiveIntakeUserPrompt({
        caseTitle: caseData.title,
        jurisdiction: caseData.jurisdiction,
        claimTypes,
        narrative,
        priorMessages: messages,
        questionCatalog: catalog,
        answeredIds,
      }),
    },
  ];
  const adaptiveOptions = { temperature: 0.3, maxTokens: 4096 };

  const result = await generateAdaptiveCompletion(
    provider,
    adaptiveMessages,
    adaptiveOptions,
    options?.streamCallbacks,
  );

  const parsed = await parseOrRetryAdaptiveTurn({
    provider,
    messages: adaptiveMessages,
    options: adaptiveOptions,
    rawContent: result.content,
  });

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
