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
}): ResolvedAdaptiveTurnState {
  const { parsed, catalog, answeredIds } = input;

  const mergedAnsweredIds = [
    ...new Set([...answeredIds, ...(parsed.coverage?.answeredQuestionIds ?? [])]),
  ];
  const nextCoverage = {
    answeredQuestionIds: mergedAnsweredIds,
    missingCategories: parsed.coverage?.missingCategories ?? [],
  };

  let complete = Boolean(parsed.complete);
  const fallbackQuestions = catalogFallbackQuestions(catalog, mergedAnsweredIds);
  let nextQuestions = normalizeNextQuestions(
    parsed.nextQuestions,
    fallbackQuestions,
    complete,
    mergedAnsweredIds,
  );

  // Prevent the conversation from ever stalling in an active state with zero questions.
  if (!complete && nextQuestions.length === 0) {
    const trimmedAssistant = parsed.assistantMessage?.trim() ?? "";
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
