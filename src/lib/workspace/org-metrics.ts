import { cache } from "react";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  caseListWhere,
  type CaseAccessSession,
} from "@/lib/cases/case-access";

export type WorkspaceOrgMetrics = {
  caseCount: number;
  factCount: number;
  evidenceCount: number;
  analysisCount: number;
  draftCount: number;
};

export const getAccessibleCaseCount = cache(
  async function getAccessibleCaseCount(
    session: CaseAccessSession,
  ): Promise<number> {
    return prisma.case.count({ where: caseListWhere(session) });
  },
);

/** Org-wide counts for dashboard stats (not limited to recent matter rows). */
export const loadWorkspaceOrgMetrics = cache(
  async function loadWorkspaceOrgMetrics(
    session: CaseAccessSession,
  ): Promise<WorkspaceOrgMetrics> {
    const caseWhere = caseScopedWhere(session);
    const scoped = { case: caseWhere } satisfies {
      case: Prisma.CaseWhereInput;
    };

    const [caseCount, factCount, evidenceCount, analysisCount, draftCount] =
      await Promise.all([
        getAccessibleCaseCount(session),
        prisma.fact.count({ where: scoped }),
        prisma.evidence.count({ where: scoped }),
        prisma.legalAnalysis.count({ where: scoped }),
        prisma.draft.count({ where: scoped }),
      ]);

    return {
      caseCount,
      factCount,
      evidenceCount,
      analysisCount,
      draftCount,
    };
  },
);