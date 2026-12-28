import type { Prisma } from "@prisma/client";

/** SSR for /cases/[id]/analysis — UI only hydrates latest analysis; POST /analyze loads full context. */
export const caseAnalysisInclude = {
  analyses: { orderBy: { createdAt: "desc" }, take: 1 },
} satisfies Prisma.CaseInclude;

/** SSR for /cases/[id]/draft — UI only hydrates latest draft; POST /draft loads full context. */
export const caseDraftInclude = {
  drafts: {
    orderBy: { createdAt: "desc" },
    take: 1,
    include: {
      comments: { orderBy: { createdAt: "desc" }, take: 50 },
    },
  },
} satisfies Prisma.CaseInclude;