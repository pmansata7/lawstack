"use client";

import { useEffect, useState } from "react";
import { getAuthFetchHeaders } from "@/lib/auth/auth-fetch-headers";
import { CasesDirectoryLazy } from "@/components/dashboard/cases-directory-lazy";
import type { WorkspaceCaseSummary } from "@/lib/workspace/product-guide";

type MattersDirectoryPayload = {
  cases: WorkspaceCaseSummary[];
  totalCaseCount: number;
  truncated: boolean;
  loadError: string | null;
};

const MATTERS_CACHE_TTL_MS = 30_000;
let cachedMatters: {
  orgName: string;
  payload: MattersDirectoryPayload;
  expiresAt: number;
} | null = null;

type MattersInvalidationListener = (event: { deletedCaseId?: string }) => void;

const mattersInvalidationListeners = new Set<MattersInvalidationListener>();

export function invalidateMattersDirectoryCache(options?: {
  deletedCaseId?: string;
  notify?: boolean;
}): void {
  cachedMatters = null;
  if (options?.notify === false) return;
  for (const listener of mattersInvalidationListeners) {
    listener({ deletedCaseId: options?.deletedCaseId });
  }
}

function readCachedMatters(orgName: string): MattersDirectoryPayload | null {
  if (!cachedMatters || cachedMatters.orgName !== orgName) return null;
  if (cachedMatters.expiresAt <= Date.now()) {
    cachedMatters = null;
    return null;
  }
  return cachedMatters.payload;
}

export function MattersDirectoryView({ orgName }: { orgName: string }) {
  const [payload, setPayload] = useState<MattersDirectoryPayload | null>(() =>
    readCachedMatters(orgName),
  );
  const [refreshToken, setRefreshToken] = useState(0);

  useEffect(() => {
    const listener: MattersInvalidationListener = ({ deletedCaseId }) => {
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
    };
    mattersInvalidationListeners.add(listener);
    return () => {
      mattersInvalidationListeners.delete(listener);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    // Download the directory chunk in parallel with the API fetch.
    void import("@/components/dashboard/cases-directory");

    void (async () => {
      try {
        const headers = await getAuthFetchHeaders();
        const res = await fetch("/api/workspace/matters", {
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
        const next: MattersDirectoryPayload = {
          cases,
          totalCaseCount: data.totalCaseCount ?? cases.length,
          truncated: Boolean(data.truncated),
          loadError: null,
        };
        cachedMatters = {
          orgName,
          payload: next,
          expiresAt: Date.now() + MATTERS_CACHE_TTL_MS,
        };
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
  }, [orgName, refreshToken]);

  if (!payload) {
    return (
      <div
        aria-busy
        className="min-h-[400px] w-full animate-pulse rounded-xl bg-tint"
      />
    );
  }

  return (
    <CasesDirectoryLazy
      orgName={orgName}
      cases={payload.cases}
      totalCaseCount={payload.totalCaseCount}
      casesTruncated={payload.truncated}
      loadError={payload.loadError}
    />
  );
}