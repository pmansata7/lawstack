"use client";

import { useEffect, useState } from "react";
import type { WorkspaceOrgMetrics } from "@/lib/workspace/org-metrics";

let resolvedOrgMetrics: WorkspaceOrgMetrics | null = null;
let orgMetricsInflight: Promise<WorkspaceOrgMetrics | null> | null = null;

function fetchWorkspaceOrgMetrics(): Promise<WorkspaceOrgMetrics | null> {
  if (resolvedOrgMetrics) {
    return Promise.resolve(resolvedOrgMetrics);
  }
  if (!orgMetricsInflight) {
    orgMetricsInflight = fetch("/api/workspace/org-metrics")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: WorkspaceOrgMetrics | null) => {
        if (data && typeof data.caseCount === "number") {
          resolvedOrgMetrics = data;
          return data;
        }
        return null;
      })
      .catch(() => null)
      .finally(() => {
        orgMetricsInflight = null;
      });
  }
  return orgMetricsInflight;
}

export function useWorkspaceOrgMetrics(
  initial: WorkspaceOrgMetrics,
): WorkspaceOrgMetrics {
  const [metrics, setMetrics] = useState(
    () => resolvedOrgMetrics ?? initial,
  );

  useEffect(() => {
    let cancelled = false;
    void fetchWorkspaceOrgMetrics().then((data) => {
      if (!cancelled && data) {
        setMetrics(data);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return metrics;
}