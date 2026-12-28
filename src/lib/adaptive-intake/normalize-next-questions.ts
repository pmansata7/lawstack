import type { FallbackIntakeQuestion } from "./fallback-questions";

export function normalizeNextQuestions(
  raw: unknown,
  fallback: FallbackIntakeQuestion[],
  complete: boolean,
): FallbackIntakeQuestion[] {
  if (complete) return [];
  if (!Array.isArray(raw)) return fallback;

  const normalized = raw
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const row = item as Record<string, unknown>;
      const id = typeof row.id === "string" ? row.id.trim() : "";
      const prompt = typeof row.prompt === "string" ? row.prompt.trim() : "";
      if (!id || !prompt) return null;
      const whyItMatters =
        typeof row.whyItMatters === "string" ? row.whyItMatters.trim() : "";
      return {
        id,
        prompt,
        ...(whyItMatters ? { whyItMatters } : {}),
      };
    })
    .filter((q): q is FallbackIntakeQuestion => q !== null);

  return normalized.length > 0 ? normalized : fallback;
}