import type { WorkspaceOrgMetrics } from "@/lib/workspace/org-metrics";

/** JSON body from `GET /api/workspace/org-metrics`. */
export type WorkspaceOrgMetricsApiResponse = WorkspaceOrgMetrics & {
  orgMemberCount: number;
};

export function isWorkspaceOrgMetricsApiResponse(
  value: unknown,
): value is WorkspaceOrgMetricsApiResponse {
  if (!value || typeof value !== "object") return false;
  const m = value as WorkspaceOrgMetricsApiResponse;
  return (
    typeof m.caseCount === "number" &&
    typeof m.factCount === "number" &&
    typeof m.evidenceCount === "number" &&
    typeof m.analysisCount === "number" &&
    typeof m.draftCount === "number" &&
    typeof m.orgMemberCount === "number"
  );
}