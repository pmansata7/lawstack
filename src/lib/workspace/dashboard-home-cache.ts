import type { WorkspaceCaseSummary } from "./product-guide";

export type WorkspaceSidebarCaseHints = {
  caseCount: number;
  latestCase: { id: string; title: string; status: string } | null;
};

export type DashboardHomePayload = {
  cases: WorkspaceCaseSummary[];
  totalCaseCount: number;
  truncated: boolean;
  loadError: string | null;
};

export const DASHBOARD_HOME_CACHE_TTL_MS = 30_000;

const homeCacheByOrg = new Map<
  string,
  { payload: DashboardHomePayload; expiresAt: number }
>();

type PrefetchedHomeEntry = {
  promise: Promise<DashboardHomePayload | null>;
  startedAt: number;
};

let pendingHomePrefetch: PrefetchedHomeEntry | null = null;

type DashboardHomeInvalidationEvent = {
  orgId?: string;
  deletedCaseId?: string;
};

type DashboardHomeInvalidationListener = (
  event: DashboardHomeInvalidationEvent,
) => void;

const invalidationListeners = new Set<DashboardHomeInvalidationListener>();

export function subscribeDashboardHomeInvalidation(
  listener: DashboardHomeInvalidationListener,
): () => void {
  invalidationListeners.add(listener);
  return () => {
    invalidationListeners.delete(listener);
  };
}

export async function fetchDashboardHomePayload(
  headers: Record<string, string>,
): Promise<DashboardHomePayload> {
  const res = await fetch("/api/workspace/home", {
    credentials: "same-origin",
    headers,
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as {
    cases?: WorkspaceCaseSummary[];
    totalCaseCount?: number;
    truncated?: boolean;
    error?: string;
  };
  if (!res.ok) {
    return {
      cases: [],
      totalCaseCount: 0,
      truncated: false,
      loadError: data.error ?? "Could not load matters.",
    };
  }
  const cases = data.cases ?? [];
  return {
    cases,
    totalCaseCount: data.totalCaseCount ?? cases.length,
    truncated: Boolean(data.truncated),
    loadError: null,
  };
}

/**
 * Starts downloading `/api/workspace/home` in parallel with `router.push("/dashboard")`
 * right after sign-in succeeds, without pulling Supabase or dashboard UI chunks into `/login`.
 */
export function prefetchDashboardHome(accessToken?: string): void {
  if (typeof window === "undefined") return;
  void import("@/components/dashboard/signed-in-landing").catch(() => {});
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
  };
  const startedAt = Date.now();
  const promise = fetchDashboardHomePayload(headers).catch(() => null);
  pendingHomePrefetch = { promise, startedAt };
}

export function consumePendingDashboardHomePrefetch():
  | Promise<DashboardHomePayload | null>
  | null {
  if (
    !pendingHomePrefetch ||
    Date.now() - pendingHomePrefetch.startedAt >= DASHBOARD_HOME_CACHE_TTL_MS
  ) {
    pendingHomePrefetch = null;
    return null;
  }
  const promise = pendingHomePrefetch.promise;
  pendingHomePrefetch = null;
  return promise;
}

export function readCachedDashboardHome(
  orgId: string,
): DashboardHomePayload | null {
  const entry = homeCacheByOrg.get(orgId);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    homeCacheByOrg.delete(orgId);
    return null;
  }
  return entry.payload;
}

export function writeCachedDashboardHome(
  orgId: string,
  payload: DashboardHomePayload,
): void {
  if (payload.loadError) return;
  homeCacheByOrg.set(orgId, {
    payload,
    expiresAt: Date.now() + DASHBOARD_HOME_CACHE_TTL_MS,
  });
}

export function invalidateDashboardHomeCache(
  orgId?: string,
  options?: { deletedCaseId?: string; notify?: boolean },
): void {
  pendingHomePrefetch = null;
  if (orgId) {
    homeCacheByOrg.delete(orgId);
  } else {
    homeCacheByOrg.clear();
  }
  if (options?.notify === false) return;
  for (const listener of invalidationListeners) {
    listener({ orgId, deletedCaseId: options?.deletedCaseId });
  }
}
