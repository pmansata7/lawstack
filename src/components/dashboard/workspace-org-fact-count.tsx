"use client";

import type { WorkspaceOrgMetrics } from "@/lib/workspace/org-metrics";
import { useWorkspaceOrgMetrics } from "@/components/dashboard/use-workspace-org-metrics";

export function WorkspaceOrgFactCount({
  orgId,
  initialMetrics,
}: {
  orgId: string;
  initialMetrics: WorkspaceOrgMetrics;
}) {
  const metrics = useWorkspaceOrgMetrics(orgId, initialMetrics);
  return <>{metrics.factCount} facts on record</>;
}