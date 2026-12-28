import type { Prisma } from "@prisma/client";

/** Transcript fields for the facts page — omits full `content` (loaded via API when needed). */
export const factsTranscriptSelect = {
  id: true,
  title: true,
  source: true,
  status: true,
  summary: true,
  recordedAt: true,
  externalId: true,
  createdAt: true,
} satisfies Prisma.CaseTranscriptSelect;