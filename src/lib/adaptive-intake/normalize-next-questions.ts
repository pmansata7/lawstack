import type { FallbackIntakeQuestion } from "./fallback-questions";

export function normalizeNextQuestions(
  raw: unknown,
  fallback: FallbackIntakeQuestion[],
  complete: boolean,
  answeredIds: readonly string[] = [],
): FallbackIntakeQuestion[] {
  if (complete) return [];
  const answeredSet = new Set(answeredIds.map((id) => id.trim()).filter(Boolean));
  const filteredFallback = fallback.filter((q) => !answeredSet.has(q.id));
  if (!Array.isArray(raw)) return filteredFallback;

  const seen = new Set<string>();
  const normalized = raw
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const row = item as Record<string, unknown>;
      const id = typeof row.id === "string" ? row.id.trim() : "";
      const prompt = typeof row.prompt === "string" ? row.prompt.trim() : "";
      if (!id || !prompt || answeredSet.has(id) || seen.has(id)) return null;
      seen.add(id);
      const whyItMatters =
        typeof row.whyItMatters === "string" ? row.whyItMatters.trim() : "";
      return {
        id,
        prompt,
        ...(whyItMatters ? { whyItMatters } : {}),
      };
    })
    .filter((q): q is FallbackIntakeQuestion => q !== null);

  return normalized.length > 0 ? normalized : filteredFallback;
}