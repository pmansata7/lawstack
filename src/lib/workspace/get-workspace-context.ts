import { cache } from "react";
import { prisma } from "@/lib/prisma";
import {
  caseListWhere,
  type CaseAccessSession,
} from "@/lib/cases/case-access";
import { getAccessibleCaseCount } from "@/lib/workspace/org-metrics";
import { pickPrimaryCase } from "@/lib/workspace/product-guide";
export interface WorkspaceSidebarContext {
  caseCount: number;
  latestCase: {
    id: string;
    title: string;
    status: string;
  } | null;
}

export const getWorkspaceSidebarContext = cache(
  async function getWorkspaceSidebarContext(
    session: CaseAccessSession,
  ): Promise<WorkspaceSidebarContext> {
    const caseWhere = caseListWhere(session);

    try {
      const [caseCount, recentCases] = await Promise.all([
        getAccessibleCaseCount(session),
        prisma.case.findMany({
          where: caseWhere,
          orderBy: { updatedAt: "desc" },
          take: 3,
          select: {
            id: true,
            title: true,
            status: true,
          },
        }),
      ]);

      return {
        caseCount,
        latestCase: pickPrimaryCase(recentCases),
      };
    } catch (error) {
      console.error("Workspace sidebar context load error:", error);
      return {
        caseCount: 0,
        latestCase: null,
      };
    }
  },
);