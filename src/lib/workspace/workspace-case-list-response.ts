import type { CaseAccessSession } from "@/lib/cases/case-access";
import { getAccessibleCaseCount } from "@/lib/workspace/org-metrics";
import type { WorkspaceCaseSummary } from "@/lib/workspace/product-guide";
import {
  type WorkspaceHomeCaseRow,
  serializeWorkspaceHomeCaseRow,
} from "@/lib/workspace/workspace-home-cases";

export const WORKSPACE_CASE_LIST_CACHE_HEADERS = {
  "Cache-Control": "private, no-store",
} as const;

export type WorkspaceCaseListPayload = {
  cases: WorkspaceCaseSummary[];
  totalCaseCount: number;
  truncated: boolean;
};

export async function buildWorkspaceCaseListPayload(
  session: CaseAccessSession,
  loadRows: (session: CaseAccessSession) => Promise<WorkspaceHomeCaseRow[]>,
): Promise<WorkspaceCaseListPayload> {
  const [totalCaseCount, rows] = await Promise.all([
    getAccessibleCaseCount(session),
    loadRows(session),
  ]);

  return {
    cases: rows.map(serializeWorkspaceHomeCaseRow),
    totalCaseCount,
    truncated: totalCaseCount > rows.length,
  };
}