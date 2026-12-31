"use client";

import { useEffect, useState } from "react";
import type { WorkspaceOrgMetrics } from "@/lib/workspace/org-metrics";
import {
  isWorkspaceOrgMetricsApiResponse,
  type WorkspaceOrgMetricsApiResponse,
} from "@/lib/workspace/org-metrics-api";

const CACHE_TTL_MS = 60_000;

function scheduleDeferredWorkspaceMetricsFetch(run: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  if ("requestIdleCallback" in window) {
    const id = window.requestIdleCallback(run, { timeout: 2_500 });
    return () => window.cancelIdleCallback(id);
  }
  const id = globalThis.setTimeout(run, 200);
  return () => globalThis.clearTimeout(id);
}

interface CachedMetricsEntry {
  data: WorkspaceOrgMetricsApiResponse;
  expiresAt: number;
}

type MetricsInvalidationListener = (targetOrgId?: string) => void;

const resolvedByOrgId = new Map<string, CachedMetricsEntry>();
const inflightByOrgId = new Map<
  string,
  Promise<WorkspaceOrgMetricsApiResponse | null>
>();
const invalidationListeners = new Set<MetricsInvalidationListener>();
let cacheGeneration = 0;

function subscribeWorkspaceOrgMetricsInvalidation(
  orgId: string,
  onInvalidate: () => void,
): () => void {
  const listener: MetricsInvalidationListener = (targetOrgId) => {
    if (targetOrgId && targetOrgId !== orgId) return;
    onInvalidate();
  };
  invalidationListeners.add(listener);
  return () => {
    invalidationListeners.delete(listener);
  };
}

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

export function invalidateWorkspaceOrgMetrics(
  orgId?: string,
  options?: { notify?: boolean },
): void {
  cacheGeneration += 1;
  if (orgId) {
    resolvedByOrgId.delete(orgId);
    inflightByOrgId.delete(orgId);
  } else {
    resolvedByOrgId.clear();
    inflightByOrgId.clear();
  }
  if (options?.notify === false) return;
  for (const listener of invalidationListeners) {
    listener(orgId);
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
    const generation = cacheGeneration;
    const request = fetch("/api/workspace/org-metrics", {
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: unknown) => {
        if (generation !== cacheGeneration) {
          return null;
        }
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
        if (inflightByOrgId.get(orgId) === request) {
          inflightByOrgId.delete(orgId);
        }
      });
    inflight = request;
    inflightByOrgId.set(orgId, request);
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
  const [refreshToken, setRefreshToken] = useState(0);

  useEffect(() => {
    return subscribeWorkspaceOrgMetricsInvalidation(orgId, () => {
      setRefreshToken((n) => n + 1);
    });
  }, [orgId]);

  useEffect(() => {
    let cancelled = false;
    const cancelSchedule = scheduleDeferredWorkspaceMetricsFetch(() => {
      void fetchWorkspaceOrgMetricsApi(orgId).then((data) => {
        if (!cancelled && data) {
          setMetrics(data);
        }
      });
    });
    return () => {
      cancelled = true;
      cancelSchedule();
    };
  }, [orgId, refreshToken]);

  return metrics;
}

/** Org member count from the same deduped `/api/workspace/org-metrics` fetch. */
export function useOrgMemberCount(orgId: string): number | null {
  const [count, setCount] = useState<number | null>(
    () => getFreshCachedMetrics(orgId)?.orgMemberCount ?? null,
  );
  const [refreshToken, setRefreshToken] = useState(0);

  useEffect(() => {
    return subscribeWorkspaceOrgMetricsInvalidation(orgId, () => {
      setRefreshToken((n) => n + 1);
    });
  }, [orgId]);

  useEffect(() => {
    let cancelled = false;
    const cancelSchedule = scheduleDeferredWorkspaceMetricsFetch(() => {
      void fetchWorkspaceOrgMetricsApi(orgId).then((data) => {
        if (!cancelled && data) {
          setCount(data.orgMemberCount);
        }
      });
    });
    return () => {
      cancelled = true;
      cancelSchedule();
    };
  }, [orgId, refreshToken]);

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
  const [refreshToken, setRefreshToken] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    return subscribeWorkspaceOrgMetricsInvalidation(orgId, () => {
      setRefreshToken((n) => n + 1);
    });
  }, [orgId, enabled]);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const cancelSchedule = scheduleDeferredWorkspaceMetricsFetch(() => {
      void fetchWorkspaceOrgMetricsApi(orgId).then((data) => {
        if (!cancelled && data) {
          setAi({
            aiReady: data.aiReady,
            aiProviderLabel: data.aiProviderLabel,
            loaded: true,
          });
        }
      });
    });
    return () => {
      cancelled = true;
      cancelSchedule();
    };
  }, [orgId, enabled, refreshToken]);

  return ai;
}