import { prisma } from "@/lib/prisma";
import {
  buildAdaptiveIntakeSystemPrompt,
  buildAdaptiveIntakeUserPrompt,
} from "@/lib/ai/adaptive-intake-prompts";
import {
  getDefendantIntakeQuestions,
  getIntakeQuestionsForClaims,
} from "@/lib/legal/intake-requirements";
import { catalogFallbackQuestions } from "@/lib/adaptive-intake/fallback-questions";
import { normalizeNextQuestions } from "@/lib/adaptive-intake/normalize-next-questions";
import { persistSuggestedFacts } from "@/lib/adaptive-intake/persist-suggested-facts";
import { persistSuggestedTimelineEntries } from "@/lib/adaptive-intake/persist-suggested-timeline";
import { resolveOrgAiProvider } from "@/lib/drafting/resolve-ai-provider";
import type { IAiProvider } from "@/lib/ai/provider";
import { resolveAssistantMessages } from "@/lib/client-intake/assistant-message";
import {
  hasUsableAdaptiveTurn,
  parseAdaptiveTurnJson,
} from "@/lib/adaptive-intake/parse-adaptive-turn";
import {
  generateAdaptiveCompletion,
  retryAdaptiveCompletionAsJson,
  type AdaptiveStreamCallbacks,
} from "@/lib/adaptive-intake/stream-adaptive-completion";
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

  if (input.answer) {
    const question =
      priorPendingQuestions.find((q) => q.id === input.answer!.questionId) ??
      catalog.find((q) => q.id === input.answer!.questionId);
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

  const promptMessages = [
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
        knownParties,
        knownFacts,
        uploadedDocuments,
      }),
    },
  ];
  const completionOptions = { temperature: 0.3, maxTokens: 4096 };

  const result = await generateAdaptiveCompletion(
    provider,
    promptMessages,
    completionOptions,
    options?.streamCallbacks,
  );

  let parsed = parseAdaptiveTurnJson(result.content);
  if (!hasUsableAdaptiveTurn(parsed)) {
    try {
      const retryResult = await retryAdaptiveCompletionAsJson(
        provider,
        promptMessages,
        completionOptions,
      );
      const retryParsed = parseAdaptiveTurnJson(retryResult.content);
      if (hasUsableAdaptiveTurn(retryParsed)) {
        parsed = retryParsed;
      }
    } catch (retryError) {
      console.warn("Adaptive intake JSON retry failed", {
        caseId,
        message: retryError instanceof Error ? retryError.message : String(retryError),
      });
    }
  }

  const nextCoverage = {
    answeredQuestionIds: [
      ...new Set([...answeredIds, ...(parsed.coverage?.answeredQuestionIds ?? [])]),
    ],
    missingCategories: parsed.coverage?.missingCategories ?? [],
  };

  const fallbackQuestions = catalogFallbackQuestions(
    catalog,
    nextCoverage.answeredQuestionIds,
  );
  const allCatalogCovered =
    catalog.length > 0 &&
    catalog.every((q) => nextCoverage.answeredQuestionIds.includes(q.id));
  const preliminaryComplete = Boolean(parsed.complete) || allCatalogCovered;
  const nextQuestions = normalizeNextQuestions(
    parsed.nextQuestions,
    fallbackQuestions,
    preliminaryComplete,
    nextCoverage.answeredQuestionIds,
  );
  const complete = preliminaryComplete || (nextQuestions.length === 0 && allCatalogCovered);

  const { assistantMessage, spokenMessage } = resolveAssistantMessages({
    assistantMessage: parsed.assistantMessage,
    spokenMessage: parsed.spokenMessage ?? parsed.spokenVariant ?? null,
    complete,
    nextQuestions,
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
