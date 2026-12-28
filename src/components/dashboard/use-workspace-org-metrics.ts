"use client";

import { useEffect, useState } from "react";
import type { WorkspaceOrgMetrics } from "@/lib/workspace/org-metrics";

const resolvedByOrgId = new Map<string, WorkspaceOrgMetrics>();
const inflightByOrgId = new Map<string, Promise<WorkspaceOrgMetrics | null>>();

function isWorkspaceOrgMetrics(value: unknown): value is WorkspaceOrgMetrics {
  if (!value || typeof value !== "object") return false;
  const m = value as WorkspaceOrgMetrics;
  return (
    typeof m.caseCount === "number" &&
    typeof m.factCount === "number" &&
    typeof m.evidenceCount === "number" &&
    typeof m.analysisCount === "number" &&
    typeof m.draftCount === "number"
  );
}

function fetchWorkspaceOrgMetrics(
  orgId: string,
): Promise<WorkspaceOrgMetrics | null> {
  const cached = resolvedByOrgId.get(orgId);
  if (cached) {
    return Promise.resolve(cached);
  }
  let inflight = inflightByOrgId.get(orgId);
  if (!inflight) {
    inflight = fetch("/api/workspace/org-metrics")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: unknown) => {
        if (isWorkspaceOrgMetrics(data)) {
          resolvedByOrgId.set(orgId, data);
          return data;
        }
        return null;
      })
      .catch(() => null)
      .finally(() => {
        inflightByOrgId.delete(orgId);
      });
    inflightByOrgId.set(orgId, inflight);
  }
  return inflight;
}

export function useWorkspaceOrgMetrics(
  orgId: string,
  initial: WorkspaceOrgMetrics,
): WorkspaceOrgMetrics {
  const [metrics, setMetrics] = useState(
    () => resolvedByOrgId.get(orgId) ?? initial,
  );

  useEffect(() => {
    let cancelled = false;
    void fetchWorkspaceOrgMetrics(orgId).then((data) => {
      if (!cancelled && data) {
        setMetrics(data);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [orgId]);

  return metrics;
}