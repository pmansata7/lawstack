import type { Prisma } from "@prisma/client";
import { factsTranscriptSelect } from "@/lib/cases/facts-transcript-select";
import {
  FACTS_PAGE_EVIDENCE_LIMIT,
  FACTS_PAGE_FACTS_LIMIT,
} from "@/lib/cases/facts-list-limits";

/** SSR payload for the facts page default tab (defers timeline/witnesses/damages rows). */
export const factsPagePrimaryInclude = {
  claims: true,
  facts: {
    orderBy: { createdAt: "desc" as const },
    take: FACTS_PAGE_FACTS_LIMIT,
    select: {
      id: true,
      statement: true,
      date: true,
      category: true,
      source: true,
    },
  },
  evidence: {
    orderBy: { createdAt: "desc" as const },
    take: FACTS_PAGE_EVIDENCE_LIMIT,
    select: {
      id: true,
      title: true,
      type: true,
      fileName: true,
      fileUrl: true,
    },
  },
  transcripts: {
    orderBy: [{ recordedAt: "desc" as const }, { createdAt: "desc" as const }],
    select: factsTranscriptSelect,
    take: 40,
  },
  _count: {
    select: {
      facts: true,
      evidence: true,
      timeline: true,
      witnesses: true,
      damages: true,
    },
  },
} satisfies Prisma.CaseInclude;