import type { IntakeQuestion } from "../legal/intake-requirements";

export type FallbackIntakeQuestion = {
  id: string;
  prompt: string;
  whyItMatters?: string;
};

export function catalogFallbackQuestions(
  catalog: IntakeQuestion[],
  answeredIds: string[],
  limit = 3,
): FallbackIntakeQuestion[] {
  return catalog
    .filter((q) => !answeredIds.includes(q.id))
    .slice(0, limit)
    .map((q) => ({
      id: q.id,
      prompt: q.prompt,
      ...(q.evidenceHint ? { whyItMatters: q.evidenceHint } : {}),
    }));
}