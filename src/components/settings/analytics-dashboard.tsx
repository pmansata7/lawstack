"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getAuthFetchHeaders } from "@/lib/auth/auth-fetch-headers";

export function AnalyticsDashboard() {
  const [summary, setSummary] = useState<{
    casesCreated: number;
    draftsGenerated: number;
    analysesRun: number;
    intakeCompleted: number;
    events: Array<{ name: string; count: number }>;
  } | null>(null);

  useEffect(() => {
    void (async () => {
      const headers = await getAuthFetchHeaders();
      const res = await fetch("/api/analytics/summary", {
        credentials: "same-origin",
        headers,
      });
      if (res.ok) setSummary(await res.json());
    })();
  }, []);

  if (!summary) return null;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <MetricCard title="Matters (30d)" value={summary.casesCreated} />
        <MetricCard title="Analyses" value={summary.analysesRun} />
        <MetricCard title="Drafts" value={summary.draftsGenerated} />
        <MetricCard title="Intakes completed" value={summary.intakeCompleted} />
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Event breakdown (30 days)</CardTitle>
        </CardHeader>
        <CardContent className="text-sm">
          {summary.events.length === 0 ? (
            <p className="text-muted-foreground">
              No organization events recorded in the last 30 days yet.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {summary.events.map((e) => (
                <li
                  key={e.name}
                  className="flex items-baseline justify-between gap-3"
                >
                  <span className="min-w-0 break-all font-mono text-xs">
                    {e.name}
                  </span>
                  <span className="shrink-0 tabular-nums">{e.count}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function MetricCard({ title, value }: { title: string; value: number }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-xs font-medium text-ink-500 sm:text-sm">
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="font-heading text-2xl font-bold tracking-[-0.03em] text-navy-950 tabular-nums sm:text-3xl">
          {value}
        </p>
      </CardContent>
    </Card>
  );
}
