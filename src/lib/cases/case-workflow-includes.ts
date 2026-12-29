import type { Prisma } from "@prisma/client";

/** SSR for /cases/[id]/analysis — UI only hydrates latest analysis; POST /analyze loads full context. */
export const caseAnalysisInclude = {
  analyses: {
    orderBy: { createdAt: "desc" as const },
    take: 1,
    select: {
      id: true,
      elementMapping: true,
      strengths: true,
      vulnerabilities: true,
      dismissalRisk: true,
      riskReasoning: true,
      citedCases: true,
      proceduralChecklist: true,
      claimStrength: true,
      createdAt: true,
    },
  },
} satisfies Prisma.CaseInclude;

/** SSR for /cases/[id]/draft — omits 20-60 KB Draft.content, reviewReport, and comments unused on DraftView. */
export const caseDraftInclude = {
  drafts: {
    orderBy: { createdAt: "desc" as const },
    take: 1,
    select: {
      id: true,
      type: true,
      title: true,
      sections: true,
      citations: true,
      version: true,
      status: true,
      createdAt: true,
    },
  },
} satisfies Prisma.CaseInclude;

/** SSR for /cases/[id]/review — omits Draft.content/citations and unused LegalAnalysis JSON blobs. */
export const caseReviewInclude = {
  drafts: {
    orderBy: { createdAt: "desc" as const },
    take: 1,
    select: {
      id: true,
      title: true,
      sections: true,
      version: true,
      status: true,
      reviewReport: true,
      comments: {
        orderBy: { createdAt: "desc" as const },
        take: 50,
        select: {
          id: true,
          userId: true,
          email: true,
          section: true,
          content: true,
          resolved: true,
          createdAt: true,
        },
      },
    },
  },
  analyses: {
    orderBy: { createdAt: "desc" as const },
    take: 1,
    select: {
      id: true,
      claimStrength: true,
      dismissalRisk: true,
      strengths: true,
      vulnerabilities: true,
    },
  },
} satisfies Prisma.CaseInclude;