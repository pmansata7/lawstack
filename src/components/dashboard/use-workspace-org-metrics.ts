"use client";

import { useEffect, useState } from "react";
import type { WorkspaceOrgMetrics } from "@/lib/workspace/org-metrics";
import {
  isWorkspaceOrgMetricsApiResponse,
  type WorkspaceOrgMetricsApiResponse,
} from "@/lib/workspace/org-metrics-api";

const CACHE_TTL_MS = 60_000;

interface CachedMetricsEntry {
  data: WorkspaceOrgMetricsApiResponse;
  expiresAt: number;
}

const resolvedByOrgId = new Map<string, CachedMetricsEntry>();
const inflightByOrgId = new Map<
  string,
  Promise<WorkspaceOrgMetricsApiResponse | null>
>();

function getFreshCachedMetrics(
  orgId: string,
): WorkspaceOrgMetricsApiResponse | null {
  const entry = resolvedByOrgId.get(orgId);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    resolvedByOrgId.delete(orgId);
    return null;
  }
  return entry.data;
}

export function invalidateWorkspaceOrgMetrics(orgId?: string): void {
  if (orgId) {
    resolvedByOrgId.delete(orgId);
    inflightByOrgId.delete(orgId);
  } else {
    resolvedByOrgId.clear();
    inflightByOrgId.clear();
  }
}

function fetchWorkspaceOrgMetricsApi(
  orgId: string,
): Promise<WorkspaceOrgMetricsApiResponse | null> {
  const cached = getFreshCachedMetrics(orgId);
  if (cached) {
    return Promise.resolve(cached);
  }
  let inflight = inflightByOrgId.get(orgId);
  if (!inflight) {
    inflight = fetch("/api/workspace/org-metrics")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: unknown) => {
        if (isWorkspaceOrgMetricsApiResponse(data)) {
          resolvedByOrgId.set(orgId, {
            data,
            expiresAt: Date.now() + CACHE_TTL_MS,
          });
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
    () => getFreshCachedMetrics(orgId) ?? initial,
  );

  useEffect(() => {
    let cancelled = false;
    void fetchWorkspaceOrgMetricsApi(orgId).then((data) => {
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

/** Org member count from the same deduped `/api/workspace/org-metrics` fetch. */
export function useOrgMemberCount(orgId: string): number | null {
  const [count, setCount] = useState<number | null>(
    () => getFreshCachedMetrics(orgId)?.orgMemberCount ?? null,
  );

  useEffect(() => {
    let cancelled = false;
    void fetchWorkspaceOrgMetricsApi(orgId).then((data) => {
      if (!cancelled && data) {
        setCount(data.orgMemberCount);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [orgId]);

  return count;
}

/** Platform AI readiness from the same deduped `/api/workspace/org-metrics` fetch. */
export function useWorkspaceAiSummary(
  orgId: string,
  enabled = true,
): {
  aiReady: boolean;
  aiProviderLabel: string;
  loaded: boolean;
} {
  const [ai, setAi] = useState(() => {
    const cached = enabled ? getFreshCachedMetrics(orgId) : null;
    return {
      aiReady: cached?.aiReady ?? false,
      aiProviderLabel: cached?.aiProviderLabel ?? "",
      loaded: Boolean(cached),
    };
  });

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void fetchWorkspaceOrgMetricsApi(orgId).then((data) => {
      if (!cancelled && data) {
        setAi({
          aiReady: data.aiReady,
          aiProviderLabel: data.aiProviderLabel,
          loaded: true,
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [orgId, enabled]);

  return ai;
}