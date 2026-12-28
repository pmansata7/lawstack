import type { Prisma } from "@prisma/client";
import { factsTranscriptSelect } from "@/lib/cases/facts-transcript-select";

/** SSR payload for the facts page default tab (defers timeline/witnesses/damages rows). */
export const factsPagePrimaryInclude = {
  claims: true,
  facts: { orderBy: { createdAt: "desc" as const } },
  evidence: { orderBy: { createdAt: "desc" as const } },
  transcripts: {
    orderBy: [{ recordedAt: "desc" as const }, { createdAt: "desc" as const }],
    select: factsTranscriptSelect,
  },
  _count: {
    select: {
      timeline: true,
      witnesses: true,
      damages: true,
    },
  },
} satisfies Prisma.CaseInclude;