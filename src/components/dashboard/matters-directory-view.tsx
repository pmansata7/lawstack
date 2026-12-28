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

export function MattersDirectoryView({ orgName }: { orgName: string }) {
  const [payload, setPayload] = useState<MattersDirectoryPayload | null>(null);

  useEffect(() => {
    let cancelled = false;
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
        setPayload({
          cases,
          totalCaseCount: data.totalCaseCount ?? cases.length,
          truncated: Boolean(data.truncated),
          loadError: null,
        });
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
  }, []);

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