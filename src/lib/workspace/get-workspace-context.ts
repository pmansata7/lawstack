import { cache } from "react";
import { type CaseAccessSession } from "@/lib/cases/case-access";
import { getAccessibleCaseCount } from "@/lib/workspace/org-metrics";
import { pickPrimaryCase } from "@/lib/workspace/product-guide";
import { getWorkspaceSidebarRecentCases } from "@/lib/workspace/workspace-home-cases";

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
    try {
      const [caseCount, recentCases] = await Promise.all([
        getAccessibleCaseCount(session),
        getWorkspaceSidebarRecentCases(session),
      ]);

      const primary = pickPrimaryCase(recentCases);

      return {
        caseCount,
        latestCase: primary
          ? {
              id: primary.id,
              title: primary.title,
              status: primary.status,
            }
          : null,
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