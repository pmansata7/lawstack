import type { IntakeQuestion } from "../legal/intake-requirements.ts";
import {
  catalogFallbackQuestions,
  type FallbackIntakeQuestion,
} from "./fallback-questions.ts";
import { normalizeNextQuestions } from "./normalize-next-questions.ts";
import type { AdaptiveTurnParsed } from "./parse-adaptive-turn.ts";
import { resolveAssistantMessages } from "../client-intake/assistant-message.ts";

export type ResolvedAdaptiveTurnState = {
  complete: boolean;
  nextQuestions: FallbackIntakeQuestion[];
  nextCoverage: {
    answeredQuestionIds: string[];
    missingCategories: string[];
  };
  assistantMessage: string;
  spokenMessage: string;
};

/**
 * Resolves coverage, pending questions, completion state, and assistant copy
 * from a parsed adaptive turn while enforcing a no-dead-end invariant:
 * a turn can never finish in `complete: false` with `nextQuestions: []`.
 */
export function resolveAdaptiveTurnState(input: {
  parsed: AdaptiveTurnParsed;
  catalog: IntakeQuestion[];
  answeredIds: string[];
  pendingQuestionId?: string | null;
}): ResolvedAdaptiveTurnState {
  const { parsed, catalog, answeredIds, pendingQuestionId } = input;

  const modelNextQuestionIds = new Set(
    Array.isArray(parsed.nextQuestions)
      ? parsed.nextQuestions
          .map((q) => (q && typeof q.id === "string" ? q.id.trim() : ""))
          .filter(Boolean)
      : [],
  );

  const pendingKeptOpenByModel =
    Boolean(pendingQuestionId) && modelNextQuestionIds.has(pendingQuestionId!);

  // Only treat pendingQuestionId as answered when the model did not keep it open
  // (e.g. if the client interrupted to correct an earlier city/date instead of
  // answering the pending question, keep the pending question open).
  const modelAnsweredIds = (parsed.coverage?.answeredQuestionIds ?? []).filter(
    (id) => !(pendingKeptOpenByModel && id === pendingQuestionId),
  );
  const implicitlyAnsweredPending =
    pendingQuestionId &&
    !pendingKeptOpenByModel &&
    (Boolean(parsed.complete) || modelNextQuestionIds.size > 0)
      ? [pendingQuestionId]
      : [];

  const mergedAnsweredIds = [
    ...new Set([
      ...answeredIds,
      ...modelAnsweredIds,
      ...implicitlyAnsweredPending,
    ]),
  ];
  const nextCoverage = {
    answeredQuestionIds: mergedAnsweredIds,
    missingCategories: parsed.coverage?.missingCategories ?? [],
  };

  const trimmedAssistantRaw = parsed.assistantMessage?.trim() ?? "";
  let complete = Boolean(parsed.complete);
  if (complete && pendingKeptOpenByModel && trimmedAssistantRaw.includes("?")) {
    complete = false;
  }
  const fallbackQuestions = catalogFallbackQuestions(catalog, mergedAnsweredIds);
  let nextQuestions = normalizeNextQuestions(
    parsed.nextQuestions,
    fallbackQuestions,
    complete,
    mergedAnsweredIds,
  );

  // Prevent the conversation from ever stalling in an active state with zero questions.
  if (!complete && nextQuestions.length === 0) {
    const trimmedAssistant = trimmedAssistantRaw;
    if (trimmedAssistant.includes("?")) {
      nextQuestions = [
        {
          id: `followup_${mergedAnsweredIds.length + 1}`,
          prompt: trimmedAssistant,
        },
      ];
    } else {
      complete = true;
    }
  }

  const { assistantMessage, spokenMessage } = resolveAssistantMessages({
    assistantMessage: parsed.assistantMessage,
    spokenMessage: parsed.spokenMessage ?? parsed.spokenVariant ?? null,
    complete,
    nextQuestions,
  });

  return {
    complete,
    nextQuestions,
    nextCoverage,
    assistantMessage,
    spokenMessage,
  };
}
