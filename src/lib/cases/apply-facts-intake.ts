import type { FactsIntakeSuggestion } from "@/lib/ai/intake-schemas";
import { prisma } from "@/lib/prisma";

export async function applyFactsIntakeSuggestion(
  caseId: string,
  suggestion: FactsIntakeSuggestion,
  options?: { defaultFactSource?: string | null },
) {
  const defaultSource = options?.defaultFactSource ?? null;

  return prisma.$transaction(async (tx) => {
    const [factsRes, timelineRes, witnessesRes, damagesRes] = await Promise.all([
      suggestion.facts.length > 0
        ? tx.fact.createMany({
            data: suggestion.facts.map((f) => ({
              caseId,
              statement: f.statement,
              date: f.date ? new Date(f.date) : null,
              category: f.category as
                | "INCIDENT"
                | "BACKGROUND"
                | "DAMAGES"
                | "PROCEDURAL"
                | "WITNESS"
                | "DOCUMENT"
                | "OTHER",
              source: f.source ?? defaultSource,
            })),
          })
        : Promise.resolve({ count: 0 }),
      suggestion.timeline.length > 0
        ? tx.timelineEntry.createMany({
            data: suggestion.timeline.map((t) => ({
              caseId,
              date: new Date(t.date),
              title: t.title,
              description: t.description ?? null,
            })),
          })
        : Promise.resolve({ count: 0 }),
      suggestion.witnesses.length > 0
        ? tx.witness.createMany({
            data: suggestion.witnesses.map((w) => ({
              caseId,
              name: w.name,
              contact: w.contact ?? null,
              statement: w.statement ?? null,
            })),
          })
        : Promise.resolve({ count: 0 }),
      suggestion.damages.length > 0
        ? tx.damages.createMany({
            data: suggestion.damages.map((d) => ({
              caseId,
              category: d.category,
              amount: d.amount,
              description: d.description ?? null,
            })),
          })
        : Promise.resolve({ count: 0 }),
      tx.case.update({
        where: { id: caseId },
        data: { status: "FACTS" },
      }),
    ]);

    return {
      facts: factsRes.count,
      timeline: timelineRes.count,
      witnesses: witnessesRes.count,
      damages: damagesRes.count,
    };
  });
}
