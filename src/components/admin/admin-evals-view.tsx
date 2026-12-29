"use client";

import { useEffect, useState } from "react";
import { getAuthFetchHeaders } from "@/lib/auth/auth-fetch-headers";
import { AdminEvalsDashboardLazy } from "@/components/admin/evals-dashboard-lazy";
import type {
  EvalSuiteCatalogItem,
  SerializedEvalRunDetail,
  SerializedEvalRunListItem,
} from "@/lib/evals/types";

type EvalsBootstrapPayload = {
  catalog: EvalSuiteCatalogItem[];
  runs: SerializedEvalRunListItem[];
  latestRun: SerializedEvalRunDetail | null;
  metrics: {
    totalRuns: number;
    rollingPassRate: number | null;
  };
  aiProvider: {
    configured: boolean;
    provider: string | null;
    model: string | null;
  };
};

const MIGRATION_WARNING =
  "Eval storage tables are not yet initialized in this database. Run Prisma/Supabase migrations to persist run history.";

export function AdminEvalsView({ initialRunId }: { initialRunId: string | null }) {
  const [payload, setPayload] = useState<EvalsBootstrapPayload | null>(null);
  const [dbWarning, setDbWarning] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    // Start downloading the evals dashboard chunk in parallel with the API fetch.
    void import("@/components/admin/evals-dashboard");
    void (async () => {
      try {
        const headers = await getAuthFetchHeaders();
        const query =
          initialRunId && initialRunId.length > 0
            ? `?run=${encodeURIComponent(initialRunId)}`
            : "";
        const res = await fetch(`/api/evals${query}`, {
          credentials: "same-origin",
          headers,
        });
        const data = (await res.json().catch(() => ({}))) as EvalsBootstrapPayload & {
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok) {
          if (res.status === 500) {
            setDbWarning(MIGRATION_WARNING);
          } else {
            setDbWarning(data.error ?? "Could not load eval runs.");
          }
          setPayload({
            catalog: [],
            runs: [],
            latestRun: null,
            metrics: { totalRuns: 0, rollingPassRate: null },
            aiProvider: {
              configured: false,
              provider: null,
              model: null,
            },
          });
          return;
        }
        setDbWarning(null);
        setPayload(data);
      } catch {
        if (!cancelled) {
          setDbWarning("Could not load eval runs.");
          setPayload({
            catalog: [],
            runs: [],
            latestRun: null,
            metrics: { totalRuns: 0, rollingPassRate: null },
            aiProvider: {
              configured: false,
              provider: null,
              model: null,
            },
          });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [initialRunId]);

  if (!payload) {
    return (
      <div
        aria-busy
        className="mx-auto max-w-7xl animate-pulse space-y-6 px-4 py-8 sm:px-8"
      >
        <div className="h-10 w-48 rounded-lg bg-tint" />
        <div className="h-64 rounded-2xl bg-tint" />
      </div>
    );
  }

  return (
    <AdminEvalsDashboardLazy
      initialCatalog={payload.catalog}
      initialRuns={payload.runs}
      initialSelectedRun={payload.latestRun}
      initialTotalRuns={payload.metrics.totalRuns}
      initialRollingPassRate={payload.metrics.rollingPassRate}
      aiProvider={payload.aiProvider}
      dbWarning={dbWarning}
    />
  );
}