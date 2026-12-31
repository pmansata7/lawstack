"use client";

import { useEffect, useState } from "react";
import { getAuthFetchHeaders } from "@/lib/auth/auth-fetch-headers";
import { SignedInLandingLazy } from "@/components/dashboard/signed-in-landing-lazy";
import { rollupMetricsFromDashboardCases } from "@/lib/workspace/rollup-case-metrics";
import type { WorkspaceCaseSummary } from "@/lib/workspace/product-guide";
import {
  consumePendingDashboardHomePrefetch,
  invalidateDashboardHomeCache,
  prefetchDashboardHome,
  readCachedDashboardHome,
  subscribeDashboardHomeInvalidation,
  writeCachedDashboardHome,
  type DashboardHomePayload,
} from "@/lib/workspace/dashboard-home-cache";

export { invalidateDashboardHomeCache, prefetchDashboardHome };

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
    readCachedDashboardHome(orgId),
  );
  const [refreshToken, setRefreshToken] = useState(0);

  useEffect(() => {
    return subscribeDashboardHomeInvalidation(
      ({ orgId: targetOrgId, deletedCaseId }) => {
        if (targetOrgId && targetOrgId !== orgId) return;
        if (deletedCaseId) {
          setPayload((prev) => {
            if (!prev) return prev;
            const nextCases = prev.cases.filter(
              (item) => item.id !== deletedCaseId,
            );
            if (nextCases.length === prev.cases.length) return prev;
            const nextTotal = Math.max(0, prev.totalCaseCount - 1);
            return {
              ...prev,
              cases: nextCases,
              totalCaseCount: nextTotal,
              truncated: nextTotal > nextCases.length,
            };
          });
        }
        setRefreshToken((n) => n + 1);
      },
    );
  }, [orgId]);

  useEffect(() => {
    let cancelled = false;
    // Start downloading the lazy view chunk concurrently with the API request.
    void import("@/components/dashboard/signed-in-landing");

    void (async () => {
      try {
        if (refreshToken === 0) {
          const prefetched = consumePendingDashboardHomePrefetch();
          if (prefetched) {
            const prefetchedPayload = await prefetched;
            if (
              !cancelled &&
              prefetchedPayload &&
              !prefetchedPayload.loadError
            ) {
              writeCachedDashboardHome(orgId, prefetchedPayload);
              setPayload(prefetchedPayload);
              return;
            }
          }
        }

        const headers = await getAuthFetchHeaders();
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
        writeCachedDashboardHome(orgId, next);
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
  }, [orgId, refreshToken]);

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