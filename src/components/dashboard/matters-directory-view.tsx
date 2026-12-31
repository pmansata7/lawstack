"use client";

import { useEffect, useState } from "react";
import { CasesDirectoryLazy } from "@/components/dashboard/cases-directory-lazy";
import type { WorkspaceCaseSummary } from "@/lib/workspace/product-guide";
import {
  readCachedMattersDirectory,
  subscribeMattersDirectoryInvalidation,
  writeCachedMattersDirectory,
  type MattersDirectoryPayload,
} from "@/lib/workspace/matters-directory-cache";
import { fetchWorkspaceAuthenticated } from "@/lib/workspace/workspace-authenticated-fetch";

export { invalidateMattersDirectoryCache } from "@/lib/workspace/matters-directory-cache";

export function MattersDirectoryView({ orgName }: { orgName: string }) {
  const [payload, setPayload] = useState<MattersDirectoryPayload | null>(() =>
    readCachedMattersDirectory(orgName),
  );
  const [refreshToken, setRefreshToken] = useState(0);

  useEffect(() => {
    return subscribeMattersDirectoryInvalidation(({ deletedCaseId }) => {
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
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    // Download the directory chunk in parallel with the API fetch.
    void import("@/components/dashboard/cases-directory");

    void (async () => {
      try {
        const res = await fetchWorkspaceAuthenticated("/api/workspace/matters");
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
        writeCachedMattersDirectory(orgName, next);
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