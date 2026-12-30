"use client";

import { useEffect, useState } from "react";
import { getAuthFetchHeaders } from "@/lib/auth/auth-fetch-headers";
import type { OrgAnalyticsSummary } from "@/lib/analytics/org-summary";

export function AnalyticsDashboard({
  initialSummary,
}: {
  initialSummary?: OrgAnalyticsSummary;
}) {
  const [summary, setSummary] = useState<OrgAnalyticsSummary | null>(
    initialSummary ?? null,
  );
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (initialSummary) return;
    let cancelled = false;
    void (async () => {
      try {
        const headers = await getAuthFetchHeaders();
        const res = await fetch("/api/analytics/summary", {
          credentials: "same-origin",
          headers,
        });
        if (cancelled) return;
        if (!res.ok) {
          setLoadError(true);
          return;
        }
        const data = (await res.json()) as OrgAnalyticsSummary;
        if (cancelled) return;
        setSummary(data);
      } catch {
        if (!cancelled) setLoadError(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [initialSummary]);

  if (loadError) {
    return (
      <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-[14px] text-red-800">
        Could not load analytics. Refresh the page or try again in a moment.
      </p>
    );
  }

  if (!summary) {
    return (
      <div
        aria-busy
        className="h-40 animate-pulse rounded-2xl bg-tint"
        aria-label="Loading analytics"
      />
    );
  }

  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-2 overflow-hidden rounded-2xl border border-navy-950/[0.07] bg-white sm:grid-cols-4">
        <MetricCell label="Matters (30d)" value={summary.casesCreated} />
        <MetricCell
          label="Analyses"
          value={summary.analysesRun}
          className="sm:border-l sm:border-navy-950/[0.06]"
        />
        <MetricCell
          label="Drafts"
          value={summary.draftsGenerated}
          className="border-t border-navy-950/[0.06] sm:border-t-0 sm:border-l"
        />
        <MetricCell
          label="Intakes completed"
          value={summary.intakeCompleted}
          className="border-t border-navy-950/[0.06] sm:border-t-0 sm:border-l"
        />
      </dl>
      <section className="rounded-2xl border border-navy-950/[0.07] bg-white px-4 py-4 sm:px-5">
        <h2 className="font-heading text-[15px] font-semibold text-navy-950">
          Event breakdown (30 days)
        </h2>
        <div className="mt-3 text-sm">
          {summary.events.length === 0 ? (
            <p className="text-ink-500">
              No organization events recorded in the last 30 days yet.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {summary.events.map((e) => (
                <li
                  key={e.name}
                  className="flex items-baseline justify-between gap-3"
                >
                  <span className="min-w-0 break-all font-mono text-xs text-ink-600">
                    {e.name}
                  </span>
                  <span className="shrink-0 tabular-nums font-medium text-navy-950">
                    {e.count}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}

function MetricCell({
  label,
  value,
  className = "",
}: {
  label: string;
  value: number;
  className?: string;
}) {
  return (
    <div className={`min-w-0 px-4 py-3.5 ${className}`}>
      <dt className="text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-500">
        {label}
      </dt>
      <dd className="mt-1 font-heading text-[22px] font-semibold tabular-nums tracking-tight text-navy-950">
        {value}
      </dd>
    </div>
  );
}
