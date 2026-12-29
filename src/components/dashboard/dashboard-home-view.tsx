"use client";

import { useEffect, useState } from "react";
import { getAuthFetchHeaders } from "@/lib/auth/auth-fetch-headers";
import { SignedInLandingLazy } from "@/components/dashboard/signed-in-landing-lazy";
import { rollupMetricsFromDashboardCases } from "@/lib/workspace/rollup-case-metrics";
import type { WorkspaceCaseSummary } from "@/lib/workspace/product-guide";

type DashboardHomePayload = {
  cases: WorkspaceCaseSummary[];
  totalCaseCount: number;
  truncated: boolean;
  loadError: string | null;
};

const HOME_CACHE_TTL_MS = 30_000;
const homeCacheByOrg = new Map<
  string,
  { payload: DashboardHomePayload; expiresAt: number }
>();

export function invalidateDashboardHomeCache(orgId?: string): void {
  if (orgId) {
    homeCacheByOrg.delete(orgId);
  } else {
    homeCacheByOrg.clear();
  }
}

function readCachedHome(orgId: string): DashboardHomePayload | null {
  const entry = homeCacheByOrg.get(orgId);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    homeCacheByOrg.delete(orgId);
    return null;
  }
  return entry.payload;
}

export function DashboardHomeView({
  orgId,
  orgName,
  orgType,
  role,
  isSuperAdmin,
  canInviteTeammates,
}: {
  orgId: string;
  orgName: string;
  orgType: string;
  role: string;
  isSuperAdmin: boolean;
  canInviteTeammates: boolean;
}) {
  const [payload, setPayload] = useState<DashboardHomePayload | null>(() =>
    readCachedHome(orgId),
  );

  useEffect(() => {
    let cancelled = false;
    // Start downloading the lazy view chunk concurrently with the API request.
    void import("@/components/dashboard/signed-in-landing");

    void (async () => {
      try {
        const headers = await getAuthFetchHeaders();
        const res = await fetch("/api/workspace/home", {
          credentials: "same-origin",
          headers,
        });
        const data = (await res.json().catch(() => ({}))) as {
          cases?: WorkspaceCaseSummary[];
          totalCaseCount?: number;
          truncated?: boolean;
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok) {
          setPayload({
            cases: [],
            totalCaseCount: 0,
            truncated: false,
            loadError: data.error ?? "Could not load matters.",
          });
          return;
        }
        const cases = data.cases ?? [];
        const next: DashboardHomePayload = {
          cases,
          totalCaseCount: data.totalCaseCount ?? cases.length,
          truncated: Boolean(data.truncated),
          loadError: null,
        };
        homeCacheByOrg.set(orgId, {
          payload: next,
          expiresAt: Date.now() + HOME_CACHE_TTL_MS,
        });
        setPayload(next);
      } catch {
        if (!cancelled) {
          setPayload({
            cases: [],
            totalCaseCount: 0,
            truncated: false,
            loadError: "Could not load matters.",
          });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [orgId]);

  if (!payload) {
    return (
      <div
        aria-busy
        className="min-h-[480px] w-full animate-pulse rounded-xl bg-tint"
      />
    );
  }

  return (
    <SignedInLandingLazy
      orgId={orgId}
      orgName={orgName}
      orgType={orgType}
      role={role}
      isSuperAdmin={isSuperAdmin}
      cases={payload.cases}
      initialWorkspaceMetrics={rollupMetricsFromDashboardCases(
        payload.cases,
        payload.totalCaseCount,
      )}
      totalCaseCount={payload.totalCaseCount}
      casesTruncated={payload.truncated}
      loadError={payload.loadError}
      canInviteTeammates={canInviteTeammates}
    />
  );
}