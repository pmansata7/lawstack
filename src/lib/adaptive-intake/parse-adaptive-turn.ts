import { parseCompletionJson } from "../ai/parse-completion-json.ts";

export type AdaptiveTurnParsed = {
  complete?: boolean;
  assistantMessage?: string;
  spokenMessage?: string;
  spokenVariant?: string | null;
  coverage?: { answeredQuestionIds?: string[]; missingCategories?: string[] };
  nextQuestions?: Array<{ id: string; prompt: string; whyItMatters?: string }>;
  suggestedFacts?: Array<{ statement: string; category: string }>;
  suggestedTimeline?: Array<{ date?: string | null; title: string; description?: string }>;
  evidenceRequests?: Array<{ title: string; reason: string }>;
};

export function parseAdaptiveTurnJson(content: string): AdaptiveTurnParsed {
  try {
    return parseCompletionJson<AdaptiveTurnParsed>(content);
  } catch {
    console.warn("Adaptive intake: could not parse model JSON");
    return {};
  }
}