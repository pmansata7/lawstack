import type { IntakeQuestion } from "@/lib/legal/intake-requirements";
import type { ClientIntakeQuestion } from "@/lib/client-intake/types";

export function catalogFallbackQuestions(
  catalog: IntakeQuestion[],
  answeredIds: string[],
  limit = 3,
): ClientIntakeQuestion[] {
  return catalog
    .filter((q) => !answeredIds.includes(q.id))
    .slice(0, limit)
    .map((q) => ({
      id: q.id,
      prompt: q.prompt,
      ...(q.evidenceHint ? { whyItMatters: q.evidenceHint } : {}),
    }));
}