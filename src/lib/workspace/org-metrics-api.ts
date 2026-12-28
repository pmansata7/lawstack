import type { WorkspaceOrgMetrics } from "@/lib/workspace/org-metrics";

/** JSON body from `GET /api/workspace/org-metrics`. */
export type WorkspaceOrgMetricsApiResponse = WorkspaceOrgMetrics & {
  orgMemberCount: number;
  aiReady: boolean;
  aiProviderLabel: string;
};

export function isWorkspaceOrgMetricsApiResponse(
  value: unknown,
): value is WorkspaceOrgMetricsApiResponse {
  if (!value || typeof value !== "object") return false;
  const m = value as WorkspaceOrgMetricsApiResponse;
  const finite = (n: unknown) => typeof n === "number" && Number.isFinite(n);
  return (
    finite(m.caseCount) &&
    finite(m.factCount) &&
    finite(m.evidenceCount) &&
    finite(m.analysisCount) &&
    finite(m.draftCount) &&
    finite(m.orgMemberCount) &&
    typeof m.aiReady === "boolean" &&
    typeof m.aiProviderLabel === "string"
  );
}