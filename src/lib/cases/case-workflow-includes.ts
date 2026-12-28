import type { Prisma } from "@prisma/client";

export const caseAnalysisInclude = {
  claims: true,
  facts: true,
  evidence: true,
  timeline: { orderBy: { date: "asc" } },
  witnesses: true,
  damages: true,
  analyses: { orderBy: { createdAt: "desc" }, take: 1 },
} satisfies Prisma.CaseInclude;

export const caseDraftInclude = {
  claims: true,
  facts: true,
  evidence: true,
  timeline: { orderBy: { date: "asc" } },
  witnesses: true,
  damages: true,
  analyses: { orderBy: { createdAt: "desc" }, take: 1 },
  drafts: {
    orderBy: { createdAt: "desc" },
    take: 1,
    include: { comments: { orderBy: { createdAt: "asc" } } },
  },
} satisfies Prisma.CaseInclude;