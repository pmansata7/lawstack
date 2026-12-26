"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, FlaskConical, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { getAuthFetchHeaders } from "@/lib/auth/auth-fetch-headers";

export function AnalyticsDashboard({
  isSuperAdmin = false,
}: {
  isSuperAdmin?: boolean;
}) {
  const [summary, setSummary] = useState<{
    casesCreated: number;
    draftsGenerated: number;
    analysesRun: number;
    intakeCompleted: number;
    events: Array<{ name: string; count: number }>;
  } | null>(null);
  const [evalOutput, setEvalOutput] = useState<string | null>(null);
  const [evalRunId, setEvalRunId] = useState<string | null>(null);
  const [evalStatus, setEvalStatus] = useState<string | null>(null);
  const [evalLoading, setEvalLoading] = useState(false);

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

  const runEval = async () => {
    setEvalLoading(true);
    try {
      const headers = await getAuthFetchHeaders();
      const res = await fetch("/api/evals/run", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          ...headers,
        },
        body: JSON.stringify({ mode: "deterministic" }),
      });
      const data = await res.json();
      setEvalOutput(data.output ?? data.error ?? "No output");
      setEvalRunId(data.run?.id ?? null);
      setEvalStatus(data.run?.status ?? (data.ok ? "PASSED" : "FAILED"));
    } finally {
      setEvalLoading(false);
    }
  };

  if (!summary) return null;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <MetricCard title="Cases (30d)" value={summary.casesCreated} />
        <MetricCard title="Analyses" value={summary.analysesRun} />
        <MetricCard title="Drafts" value={summary.draftsGenerated} />
        <MetricCard title="Intake completed" value={summary.intakeCompleted} />
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Event breakdown</CardTitle>
        </CardHeader>
        <CardContent className="text-sm">
          <ul className="space-y-1.5">
            {summary.events.map((e) => (
              <li key={e.name} className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 break-all font-mono text-xs">{e.name}</span>
                <span className="shrink-0 tabular-nums">{e.count}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <FlaskConical className="h-4 w-4 shrink-0 text-brand-600" />
            <CardTitle className="text-base">Evaluation suite</CardTitle>
            {evalStatus && (
              <Badge
                variant={evalStatus === "PASSED" ? "secondary" : "destructive"}
                className={
                  evalStatus === "PASSED"
                    ? "bg-success-500/10 text-success-500"
                    : undefined
                }
              >
                {evalStatus}
              </Badge>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isSuperAdmin && (
              <Button size="sm" variant="outline" asChild>
                <Link
                  href={
                    evalRunId ? `/admin/evals?run=${evalRunId}` : "/admin/evals"
                  }
                >
                  Open Admin Evals
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            )}
            <Button size="sm" onClick={runEval} disabled={evalLoading}>
              {evalLoading && <Loader2 className="mr-2 h-3 w-3 animate-spin" />}
              Run deterministic evals
            </Button>
          </div>
        </CardHeader>
        {evalOutput && (
          <CardContent>
            <pre className="max-h-56 overflow-auto rounded-xl bg-muted p-3 font-mono text-xs">
              {evalOutput}
            </pre>
          </CardContent>
        )}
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
