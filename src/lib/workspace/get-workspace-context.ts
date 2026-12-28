import { cache } from "react";
import { headers } from "next/headers";
import { type CaseAccessSession } from "@/lib/cases/case-access";
import { getAccessibleCaseCount } from "@/lib/workspace/org-metrics";
import { pickPrimaryCase } from "@/lib/workspace/product-guide";
import {
  getWorkspaceHomeCaseRows,
  getWorkspaceSidebarRecentCases,
  isWorkspaceDashboardHomePath,
} from "@/lib/workspace/workspace-home-cases";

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
      const pathname = (await headers()).get("x-pathname") ?? "";
      const onDashboardHome = isWorkspaceDashboardHomePath(pathname);

      const [caseCount, recentCases] = await Promise.all([
        getAccessibleCaseCount(session),
        onDashboardHome
          ? getWorkspaceHomeCaseRows(session)
          : getWorkspaceSidebarRecentCases(session),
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