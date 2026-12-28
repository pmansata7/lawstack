import { coerceFactCategory } from "@/lib/ai/fact-category";
import { prisma } from "@/lib/prisma";

type SuggestedFact = { statement?: string; category?: unknown };

export async function persistSuggestedFacts(
  caseId: string,
  suggested: SuggestedFact[],
): Promise<void> {
  const data = suggested
    .filter((f) => typeof f.statement === "string" && f.statement.trim())
    .map((f) => ({
      caseId,
      statement: f.statement!.trim(),
      category: coerceFactCategory(f.category),
    }));

  if (data.length === 0) return;

  try {
    await prisma.fact.createMany({ data });
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error
        ? String((error as { code: unknown }).code)
        : "unknown";
    console.warn("Adaptive intake: skipped fact persistence", { caseId, code });
  }
}