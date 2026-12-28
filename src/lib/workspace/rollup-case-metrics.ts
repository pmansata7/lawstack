import type { WorkspaceCaseSummary } from "@/lib/workspace/product-guide";
import type { WorkspaceOrgMetrics } from "@/lib/workspace/org-metrics";

/** Fast fallback from the dashboard home case window (not org-wide). */
export function rollupMetricsFromDashboardCases(
  cases: WorkspaceCaseSummary[],
  totalCaseCount: number,
): WorkspaceOrgMetrics {
  return {
    caseCount: totalCaseCount,
    factCount: cases.reduce((n, c) => n + c.counts.facts, 0),
    evidenceCount: cases.reduce((n, c) => n + c.counts.evidence, 0),
    analysisCount: cases.reduce((n, c) => n + c.counts.analyses, 0),
    draftCount: cases.reduce((n, c) => n + c.counts.drafts, 0),
  };
}