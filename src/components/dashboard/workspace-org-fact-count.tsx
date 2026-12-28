"use client";

import type { WorkspaceOrgMetrics } from "@/lib/workspace/org-metrics";
import { useWorkspaceOrgMetrics } from "@/components/dashboard/use-workspace-org-metrics";

export function WorkspaceOrgFactCount({
  initialMetrics,
}: {
  initialMetrics: WorkspaceOrgMetrics;
}) {
  const metrics = useWorkspaceOrgMetrics(initialMetrics);
  return <>{metrics.factCount} facts on record</>;
}