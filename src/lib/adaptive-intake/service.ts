import { prisma } from "@/lib/prisma";
import {
  buildAdaptiveAnswerMergePrompt,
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
import { parseAiJson, resolveOrgAiProvider } from "@/lib/drafting/resolve-ai-provider";
import type { IAiProvider } from "@/lib/ai/provider";
import { resolveAssistantMessages } from "@/lib/client-intake/assistant-message";

type AdaptiveTurnParsed = {
  complete?: boolean;
  assistantMessage?: string;
  spokenMessage?: string;
  spokenVariant?: string | null;
  coverage?: { answeredQuestionIds?: string[]; missingCategories?: string[] };
  nextQuestions?: Array<{ id: string; prompt: string; whyItMatters?: string }>;
  suggestedFacts?: Array<{ statement: string; category: string }>;
  evidenceRequests?: Array<{ title: string; reason: string }>;
};

function parseAdaptiveTurnJson(content: string): AdaptiveTurnParsed {
  try {
    return parseAiJson(content) as AdaptiveTurnParsed;
  } catch {
    console.warn("Adaptive intake: could not parse model JSON");
    return {};
  }
}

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
  options?: { getProvider?: (organizationId: string) => Promise<IAiProvider> },
) {
  const caseData = await prisma.case.findFirst({
    where: { id: caseId, organizationId },
    include: { claims: true, facts: true },
  });
  if (!caseData) throw new Error("Case not found");

  const session = await getOrCreateIntakeSession(caseId);
  const messages = (session.messages as SessionMessage[]) ?? [];
  const coverage = (session.coverage as { answeredQuestionIds?: string[] }) ?? {};
  const answeredIds = coverage.answeredQuestionIds ?? [];

  const claimTypes = caseData.claims.map((c) => c.claimType);
  const catalog =
    caseData.partyRole === "DEFENDANT"
      ? getDefendantIntakeQuestions()
      : getIntakeQuestionsForClaims(claimTypes);

  const provider = options?.getProvider
    ? await options.getProvider(organizationId)
    : await resolveOrgAiProvider(organizationId);

  if (input.answer) {
    const question = catalog.find((q) => q.id === input.answer!.questionId);
    messages.push({
      role: "user",
      content: `Q (${input.answer.questionId}): ${question?.prompt ?? input.answer.questionId}\nA: ${input.answer.answer}`,
    });

    const mergeResult = await provider.generateCompletion(
      [
        { role: "system", content: "Return strict JSON only." },
        {
          role: "user",
          content: buildAdaptiveAnswerMergePrompt({
            questionId: input.answer.questionId,
            question: question?.prompt ?? input.answer.questionId,
            answer: input.answer.answer,
            existingFacts: caseData.facts.map((f) => f.statement),
          }),
        },
      ],
      { temperature: 0.2, maxTokens: 2048 },
    );

    let merged: {
      factsToAdd?: Array<{ statement: string; category: string }>;
      timelineToAdd?: Array<{ date: string | null; title: string; description: string }>;
    } = {};
    try {
      merged = parseAiJson(mergeResult.content) as typeof merged;
    } catch {
      console.warn("Adaptive intake merge: could not parse model JSON");
    }

    if (merged.factsToAdd?.length) {
      await persistSuggestedFacts(caseId, merged.factsToAdd);
    }
    if (merged.timelineToAdd?.length) {
      await persistSuggestedTimelineEntries(caseId, merged.timelineToAdd);
    }

    if (!answeredIds.includes(input.answer.questionId)) {
      answeredIds.push(input.answer.questionId);
    }
  }

  const narrative =
    input.narrative ??
    messages.find((m) => m.role === "user" && m.content.startsWith("Narrative:"))?.content?.replace(/^Narrative:\s*/, "") ??
    caseData.facts.map((f) => f.statement).join(" ");

  if (input.narrative) {
    messages.push({ role: "user", content: `Narrative: ${input.narrative}` });
  }

  const result = await provider.generateCompletion(
    [
      {
        role: "system",
        content: buildAdaptiveIntakeSystemPrompt(caseData.partyRole),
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
        }),
      },
    ],
    { temperature: 0.3, maxTokens: 3072 },
  );

  const parsed = parseAdaptiveTurnJson(result.content);
  const fallbackQuestions = catalogFallbackQuestions(catalog, answeredIds);
  const nextQuestions = normalizeNextQuestions(
    parsed.nextQuestions,
    fallbackQuestions,
    Boolean(parsed.complete),
  );

  const nextCoverage = {
    answeredQuestionIds: [
      ...new Set([...answeredIds, ...(parsed.coverage?.answeredQuestionIds ?? [])]),
    ],
    missingCategories: parsed.coverage?.missingCategories ?? [],
  };

  if (parsed.suggestedFacts?.length) {
    await persistSuggestedFacts(caseId, parsed.suggestedFacts);
  }

  const complete = Boolean(parsed.complete);
  const { assistantMessage, spokenMessage } = resolveAssistantMessages({
    assistantMessage: parsed.assistantMessage,
    spokenMessage: parsed.spokenMessage ?? parsed.spokenVariant ?? null,
    complete,
    nextQuestions,
  });

  messages.push({ role: "assistant", content: assistantMessage });

  const phase = complete ? "complete" : "active";
  const updated = await prisma.intakeSession.update({
    where: { caseId },
    data: {
      messages,
      pendingQuestions: nextQuestions,
      coverage: nextCoverage,
      phase,
    },
  });

  return {
    session: updated,
    complete,
    nextQuestions,
    evidenceRequests: parsed.evidenceRequests ?? [],
    assistantMessage,
    spokenMessage,
  };
}
