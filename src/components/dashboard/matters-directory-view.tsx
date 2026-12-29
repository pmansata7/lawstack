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

export function invalidateMattersDirectoryCache(): void {
  cachedMatters = null;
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
  }, [orgName]);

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