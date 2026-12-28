"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Cpu,
  FlaskConical,
  GitCompare,
  Layers,
  Loader2,
  MinusCircle,
  Play,
  RefreshCw,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { getAuthFetchHeaders } from "@/lib/auth/auth-fetch-headers";
import { formatEvalDuration } from "@/lib/evals/scoring";
import type {
  EvalCaseOutcome,
  EvalMode,
  EvalSuiteCatalogItem,
  SerializedEvalRunDetail,
  SerializedEvalRunListItem,
} from "@/lib/evals/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { ScopeBadge } from "@/components/settings/scope-badge";

export interface AdminEvalsDashboardProps {
  initialCatalog: EvalSuiteCatalogItem[];
  initialRuns: SerializedEvalRunListItem[];
  initialSelectedRun: SerializedEvalRunDetail | null;
  initialTotalRuns: number;
  initialRollingPassRate: number | null;
  aiProvider: {
    configured: boolean;
    provider: string | null;
    model: string | null;
  };
  dbWarning?: string | null;
}

type ResultFilter = "all" | "failed" | "passed" | "skipped";

export function AdminEvalsDashboard({
  initialCatalog,
  initialRuns,
  initialSelectedRun,
  initialTotalRuns,
  initialRollingPassRate,
  aiProvider,
  dbWarning,
}: AdminEvalsDashboardProps) {
  const [catalog] = useState<EvalSuiteCatalogItem[]>(initialCatalog);
  const [runs, setRuns] = useState<SerializedEvalRunListItem[]>(initialRuns);
  const [selectedRun, setSelectedRun] =
    useState<SerializedEvalRunDetail | null>(initialSelectedRun);
  const [totalRuns, setTotalRuns] = useState<number>(initialTotalRuns);
  const [rollingPassRate, setRollingPassRate] = useState<number | null>(
    initialRollingPassRate,
  );

  const [mode, setMode] = useState<EvalMode>("deterministic");
  const [suiteFilter, setSuiteFilter] = useState<string>("__all__");
  const [running, setRunning] = useState(false);
  const [loadingRunId, setLoadingRunId] = useState<string | null>(null);
  const [deletingRunId, setDeletingRunId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [resultFilter, setResultFilter] = useState<ResultFilter>("all");
  const [resultSuiteFilter, setResultSuiteFilter] = useState<string>("__all__");
  const [expandedCases, setExpandedCases] = useState<Record<string, boolean>>(
    {},
  );
  const [activeTab, setActiveTab] = useState<string>("results");

  const deterministicCaseCount = useMemo(
    () =>
      catalog
        .filter((s) => s.category === "deterministic")
        .reduce((sum, s) => sum + s.caseCount, 0),
    [catalog],
  );
  const liveAiCaseCount = useMemo(
    () =>
      catalog
        .filter((s) => s.category === "live_ai")
        .reduce((sum, s) => sum + s.caseCount, 0),
    [catalog],
  );

  const availableSuitesForMode = useMemo(() => {
    if (mode === "deterministic") {
      return catalog.filter((s) => s.category === "deterministic");
    }
    if (mode === "live") {
      return catalog.filter((s) => s.category === "live_ai");
    }
    return catalog;
  }, [catalog, mode]);

  const trendRuns = useMemo(
    () =>
      [...runs]
        .filter((r) => r.status === "PASSED" || r.status === "FAILED")
        .slice(0, 14)
        .reverse(),
    [runs],
  );

  const filteredResults = useMemo(() => {
    if (!selectedRun) return [];
    return selectedRun.results.filter((r) => {
      if (resultSuiteFilter !== "__all__" && r.suiteId !== resultSuiteFilter) {
        return false;
      }
      if (resultFilter === "failed") return !r.passed && !r.skipped;
      if (resultFilter === "passed") return r.passed && !r.skipped;
      if (resultFilter === "skipped") return r.skipped;
      return true;
    });
  }, [selectedRun, resultFilter, resultSuiteFilter]);

  const refreshRuns = async () => {
    setRefreshing(true);
    try {
      const headers = await getAuthFetchHeaders();
      const res = await fetch("/api/evals", {
        credentials: "same-origin",
        headers,
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Failed to refresh eval runs");
      }
      const data = await res.json();
      setRuns(data.runs ?? []);
      setTotalRuns(data.metrics?.totalRuns ?? 0);
      setRollingPassRate(data.metrics?.rollingPassRate ?? null);
      if (data.latestRun && !selectedRun) {
        setSelectedRun(data.latestRun);
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not refresh evals",
      );
    } finally {
      setRefreshing(false);
    }
  };

  const selectRun = async (runId: string) => {
    if (selectedRun?.id === runId) return;
    setLoadingRunId(runId);
    try {
      const headers = await getAuthFetchHeaders();
      const res = await fetch(`/api/evals/${runId}`, {
        credentials: "same-origin",
        headers,
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Failed to load eval run");
      }
      const data = await res.json();
      setSelectedRun(data.run);
      setResultFilter("all");
      setResultSuiteFilter("__all__");
      setExpandedCases({});
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not load eval run",
      );
    } finally {
      setLoadingRunId(null);
    }
  };

  const triggerRun = async (overrides?: {
    mode?: EvalMode;
    suiteId?: string | null;
  }) => {
    const runMode = overrides?.mode ?? mode;
    const runSuiteId =
      overrides?.suiteId !== undefined
        ? overrides.suiteId
        : suiteFilter === "__all__"
          ? null
          : suiteFilter;

    if (runMode === "live" && !aiProvider.configured) {
      toast.error(
        "Configure platform AI environment keys (see Admin → Platform Keys & AI) before running Live AI evals.",
      );
      return;
    }

    setRunning(true);
    try {
      const headers = await getAuthFetchHeaders();
      const res = await fetch("/api/evals/run", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          ...headers,
        },
        body: JSON.stringify({
          mode: runMode,
          ...(runSuiteId ? { suiteId: runSuiteId } : {}),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "Eval run failed");
      }

      const newRun = data.run as SerializedEvalRunDetail;
      setSelectedRun(newRun);
      setRuns((prev) => {
        const next = [newRun, ...prev.filter((r) => r.id !== newRun.id)].slice(
          0,
          30,
        );
        const completed = next.filter(
          (r) => r.status === "PASSED" || r.status === "FAILED",
        );
        if (completed.length > 0) {
          const avg =
            completed.reduce((sum, r) => sum + r.passRate, 0) /
            completed.length;
          setRollingPassRate(Math.round(avg * 10) / 10);
        }
        return next;
      });
      setTotalRuns((prev) => prev + 1);
      setResultFilter("all");
      setResultSuiteFilter("__all__");
      setActiveTab("results");

      // Auto-expand any failed cases so admins see issues immediately
      const autoExpanded: Record<string, boolean> = {};
      for (const r of newRun.results) {
        if (!r.passed && !r.skipped) {
          autoExpanded[`${r.suiteId}::${r.caseId}`] = true;
        }
      }
      setExpandedCases(autoExpanded);

      if (newRun.status === "PASSED") {
        toast.success(
          `Eval passed: ${newRun.passedCases}/${newRun.totalCases - newRun.skippedCases} cases (${newRun.avgScore}% avg score)`,
        );
      } else {
        toast.warning(
          `Eval finished with ${newRun.failedCases} failed case${newRun.failedCases === 1 ? "" : "s"}`,
        );
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Eval run failed");
    } finally {
      setRunning(false);
    }
  };

  const deleteRun = async (runId: string) => {
    setDeletingRunId(runId);
    try {
      const headers = await getAuthFetchHeaders();
      const res = await fetch(`/api/evals/${runId}`, {
        method: "DELETE",
        credentials: "same-origin",
        headers,
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Failed to delete run");
      }
      const nextRuns = runs.filter((r) => r.id !== runId);
      setRuns(nextRuns);
      setTotalRuns((prev) => Math.max(0, prev - 1));
      if (selectedRun?.id === runId) {
        if (nextRuns[0]) {
          await selectRun(nextRuns[0].id);
        } else {
          setSelectedRun(null);
        }
      }
      toast.success("Eval run deleted");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not delete eval run",
      );
    } finally {
      setDeletingRunId(null);
    }
  };

  const toggleCaseExpanded = (key: string) => {
    setExpandedCases((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleModeChange = (nextMode: EvalMode) => {
    setMode(nextMode);
    setSuiteFilter("__all__");
  };

  const executedInSelected = selectedRun
    ? selectedRun.totalCases - selectedRun.skippedCases
    : 0;
  const totalTokensInSelected = selectedRun
    ? selectedRun.promptTokens + selectedRun.completionTokens
    : 0;

  return (
    <div className="space-y-6">
      {/* Header & Runner Controls */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/admin"
              className="section-kicker hover:underline"
            >
              Platform Admin
            </Link>
            <span className="text-xs text-ink-300">/</span>
            <span className="text-[13px] font-medium text-ink-500">Evals</span>
            <ScopeBadge scope="platform" />
          </div>
          <h1 className="heading-display mt-1.5 text-[28px] sm:text-[32px]">
            Evaluation console
          </h1>
          <p className="mt-1.5 max-w-2xl text-[14.5px] leading-relaxed text-ink-600">
            Verify Lawstack intake schemas, legal rule packs, prompt contracts,
            and live LLM litigation outputs across{" "}
            <span className="font-medium text-navy-950">
              {catalog.length} suites
            </span>{" "}
            ({deterministicCaseCount} deterministic · {liveAiCaseCount} live AI).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium ring-1",
              aiProvider.configured
                ? "bg-success-500/8 text-success-500 ring-success-500/20"
                : "bg-surface text-ink-600 ring-navy-950/[0.08]",
            )}
          >
            <Cpu className="h-3.5 w-3.5" />
            {aiProvider.configured
              ? `${aiProvider.provider}${aiProvider.model ? ` · ${aiProvider.model}` : ""}`
              : "AI key not configured"}
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={refreshRuns}
            disabled={refreshing}
          >
            <RefreshCw
              className={cn("h-3.5 w-3.5", refreshing && "animate-spin")}
            />
            Refresh
          </Button>
        </div>
      </div>

      {dbWarning && (
        <div className="flex items-start gap-3 rounded-2xl border border-gold-400/35 bg-gold-400/10 p-4 text-sm text-navy-950">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-gold-400" />
          <p>{dbWarning}</p>
        </div>
      )}

      {/* Run Trigger Toolbar */}
      <Card>
        <CardContent className="flex flex-col gap-4 py-1 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-xl bg-surface p-1">
              {(
                [
                  {
                    id: "deterministic",
                    label: "Deterministic",
                    count: deterministicCaseCount,
                  },
                  { id: "live", label: "Live AI", count: liveAiCaseCount },
                  {
                    id: "all",
                    label: "Full suite",
                    count: deterministicCaseCount + liveAiCaseCount,
                  },
                ] as const
              ).map((option) => {
                const active = mode === option.id;
                const disabled =
                  option.id === "live" && !aiProvider.configured;
                return (
                  <button
                    key={option.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => handleModeChange(option.id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all",
                      active
                        ? "bg-white text-navy-950 shadow-2xs"
                        : "text-ink-600 hover:text-navy-950",
                      disabled && "cursor-not-allowed opacity-45",
                    )}
                    title={
                      disabled
                        ? "Configure platform AI keys (Admin → Platform Keys & AI) first"
                        : undefined
                    }
                  >
                    {option.id === "live" && (
                      <Sparkles className="h-3 w-3 text-brand-600" />
                    )}
                    {option.label}
                    <span className="rounded-full bg-surface px-1.5 py-0.2 text-[10.5px] font-medium text-ink-500 tabular-nums">
                      {option.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor="eval-suite-select"
                className="text-xs font-medium text-ink-500"
              >
                Suite
              </label>
              <select
                id="eval-suite-select"
                value={suiteFilter}
                onChange={(e) => setSuiteFilter(e.target.value)}
                className="h-9 rounded-xl border border-navy-950/12 bg-white px-3 text-xs font-medium text-navy-950 outline-none focus:border-navy-950"
              >
                <option value="__all__">
                  All {mode === "all" ? "" : `${mode} `}suites (
                  {availableSuitesForMode.reduce(
                    (sum, s) => sum + s.caseCount,
                    0,
                  )}{" "}
                  cases)
                </option>
                {availableSuitesForMode.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.caseCount})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {!aiProvider.configured && (
              <Link
                href="/admin"
                className="text-xs font-medium text-brand-600 hover:underline"
              >
                Configure AI key in Admin →
              </Link>
            )}
            <Button
              onClick={() => triggerRun()}
              disabled={running}
              className="min-w-[140px]"
            >
              {running ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Running evals…
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  Run evals
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="text-xs font-medium">
              Selected run pass rate
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-2">
              <p className="font-heading text-3xl font-semibold tracking-[-0.03em] text-navy-950 tabular-nums">
                {selectedRun ? `${selectedRun.passRate}%` : "—"}
              </p>
              {selectedRun?.comparison && (
                <DeltaPill
                  delta={selectedRun.comparison.passRateDelta}
                  suffix="%"
                />
              )}
            </div>
            <p className="mt-1 text-xs text-ink-500 tabular-nums">
              {selectedRun
                ? `${selectedRun.passedCases} passed · ${selectedRun.failedCases} failed${selectedRun.skippedCases > 0 ? ` · ${selectedRun.skippedCases} skipped` : ""}`
                : "Run an evaluation to see results"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="text-xs font-medium">
              Weighted avg score
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-2">
              <p className="font-heading text-3xl font-semibold tracking-[-0.03em] text-navy-950 tabular-nums">
                {selectedRun ? `${selectedRun.avgScore}%` : "—"}
              </p>
              {selectedRun?.comparison && (
                <DeltaPill
                  delta={selectedRun.comparison.avgScoreDelta}
                  suffix=" pts"
                />
              )}
            </div>
            <p className="mt-1 text-xs text-ink-500">
              {selectedRun
                ? `Across ${executedInSelected} executed case${executedInSelected === 1 ? "" : "s"}`
                : "0–100 weighted rubric score"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="text-xs font-medium">
              Run history & rolling avg
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="font-heading text-3xl font-semibold tracking-[-0.03em] text-navy-950 tabular-nums">
              {totalRuns}
            </p>
            <p className="mt-1 text-xs text-ink-500 tabular-nums">
              {rollingPassRate !== null
                ? `${rollingPassRate}% rolling pass rate (recent)`
                : "No completed runs yet"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="text-xs font-medium">
              Latency & token usage
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="font-heading text-3xl font-semibold tracking-[-0.03em] text-navy-950 tabular-nums">
              {selectedRun ? formatEvalDuration(selectedRun.durationMs) : "—"}
            </p>
            <p className="mt-1 text-xs text-ink-500 tabular-nums">
              {totalTokensInSelected > 0
                ? `${totalTokensInSelected.toLocaleString()} tokens (${selectedRun?.promptTokens.toLocaleString()} in / ${selectedRun?.completionTokens.toLocaleString()} out)`
                : selectedRun
                  ? "0 LLM tokens (deterministic)"
                  : "Tracks live AI prompt & completion tokens"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Pass-Rate Trend Strip */}
      {trendRuns.length >= 2 && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="text-sm">Pass rate trend</CardTitle>
              <CardDescription className="text-xs">
                Last {trendRuns.length} completed runs (click any bar to inspect)
              </CardDescription>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-ink-500">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-success-500" /> Passed
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-destructive" /> Failed
              </span>
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex h-24 items-end gap-1.5 pt-2">
              {trendRuns.map((run) => {
                const isSelected = selectedRun?.id === run.id;
                const heightPct = Math.max(8, Math.round(run.passRate));
                return (
                  <button
                    key={run.id}
                    type="button"
                    onClick={() => void selectRun(run.id)}
                    title={`${new Date(run.createdAt).toLocaleString()} · ${run.mode} · ${run.passRate}% pass (${run.avgScore}% avg)`}
                    className={cn(
                      "group relative flex h-full flex-1 flex-col items-center justify-end rounded-lg px-0.5 py-1 transition-colors",
                      isSelected ? "bg-brand-50 ring-1 ring-brand-600/30" : "hover:bg-surface",
                    )}
                  >
                    <div
                      className={cn(
                        "w-full max-w-[32px] rounded-t-md transition-all",
                        run.status === "PASSED"
                          ? "bg-success-500/80 group-hover:bg-success-500"
                          : "bg-destructive/80 group-hover:bg-destructive",
                      )}
                      style={{ height: `${heightPct}%` }}
                    />
                    <span className="mt-1 text-[10px] font-medium text-ink-500 tabular-nums">
                      {Math.round(run.passRate)}%
                    </span>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Main Workbench: History Rail + Inspection Tabs */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Run History Sidebar */}
        <Card className="lg:col-span-4">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Run history</CardTitle>
            <CardDescription className="text-xs">
              Latest {runs.length} evaluation run{runs.length === 1 ? "" : "s"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {runs.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-surface/50 px-4 py-10 text-center text-xs text-ink-500">
                No persisted eval runs yet. Click <strong>Run evals</strong>{" "}
                above to execute your first benchmark run.
              </div>
            ) : (
              <ul className="max-h-[36rem] space-y-1.5 overflow-y-auto pr-1">
                {runs.map((run) => {
                  const active = selectedRun?.id === run.id;
                  const executed = run.totalCases - run.skippedCases;
                  return (
                    <li key={run.id}>
                      <div
                        className={cn(
                          "group flex items-start justify-between gap-2 rounded-xl p-3 transition-all",
                          active
                            ? "bg-navy-950 text-white shadow-xs"
                            : "bg-surface/65 text-navy-950 hover:bg-surface",
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => void selectRun(run.id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex items-center gap-2">
                            {loadingRunId === run.id ? (
                              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                            ) : run.status === "PASSED" ? (
                              <CheckCircle2
                                className={cn(
                                  "h-3.5 w-3.5 shrink-0",
                                  active ? "text-emerald-300" : "text-success-500",
                                )}
                              />
                            ) : (
                              <XCircle
                                className={cn(
                                  "h-3.5 w-3.5 shrink-0",
                                  active ? "text-red-300" : "text-destructive",
                                )}
                              />
                            )}
                            <span className="truncate text-xs font-semibold">
                              {run.suiteFilter ?? `All ${run.mode} suites`}
                            </span>
                          </div>
                          <div
                            className={cn(
                              "mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums",
                              active ? "text-white/75" : "text-ink-500",
                            )}
                          >
                            <span className="font-semibold">
                              {run.passedCases}/{executed} ({run.passRate}%)
                            </span>
                            <span>·</span>
                            <span>{formatEvalDuration(run.durationMs)}</span>
                            <span>·</span>
                            <span className="uppercase">{run.mode}</span>
                          </div>
                          <p
                            className={cn(
                              "mt-1 truncate text-[10.5px]",
                              active ? "text-white/60" : "text-ink-400",
                            )}
                          >
                            {new Date(run.createdAt).toLocaleString()}
                            {run.triggeredByEmail
                              ? ` · ${run.triggeredByEmail}`
                              : ""}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteRun(run.id)}
                          disabled={deletingRunId === run.id}
                          aria-label="Delete eval run"
                          className={cn(
                            "rounded-lg p-1.5 opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100",
                            active
                              ? "text-white/70 hover:bg-white/15 hover:text-white"
                              : "text-ink-400 hover:bg-destructive/10 hover:text-destructive",
                          )}
                        >
                          {deletingRunId === run.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Right Detail / Catalog / Diff Panel */}
        <div className="lg:col-span-8">
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <TabsList>
                <TabsTrigger value="results">
                  <FlaskConical className="h-3.5 w-3.5" />
                  Run results
                </TabsTrigger>
                <TabsTrigger value="catalog">
                  <Layers className="h-3.5 w-3.5" />
                  Suite catalog ({catalog.length})
                </TabsTrigger>
                <TabsTrigger value="comparison">
                  <GitCompare className="h-3.5 w-3.5" />
                  Regression diff
                </TabsTrigger>
              </TabsList>

              {selectedRun && activeTab === "results" && (
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-500">
                  {selectedRun.provider && (
                    <Badge variant="outline" className="font-mono text-[10.5px]">
                      {selectedRun.provider}
                      {selectedRun.model ? ` / ${selectedRun.model}` : ""}
                    </Badge>
                  )}
                  <Badge
                    variant={
                      selectedRun.status === "PASSED"
                        ? "secondary"
                        : "destructive"
                    }
                    className={
                      selectedRun.status === "PASSED"
                        ? "bg-success-500/10 text-success-500"
                        : undefined
                    }
                  >
                    {selectedRun.status}
                  </Badge>
                </div>
              )}
            </div>

            {/* Tab 1: Run Results */}
            <TabsContent value="results" className="space-y-4">
              {!selectedRun ? (
                <Card>
                  <CardContent className="py-16 text-center">
                    <FlaskConical className="mx-auto h-8 w-8 text-ink-300" />
                    <p className="mt-3 text-sm font-semibold text-navy-950">
                      No eval run selected
                    </p>
                    <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-ink-500">
                      Run the deterministic suite to test intake schemas, claim
                      templates, procedural rule packs, and prompt contracts in
                      under a second — or run Live AI suites against your
                      configured model.
                    </p>
                    <div className="mt-5 flex justify-center gap-2.5">
                      <Button
                        size="sm"
                        onClick={() => triggerRun({ mode: "deterministic", suiteId: null })}
                        disabled={running}
                      >
                        <Play className="h-3.5 w-3.5" />
                        Run deterministic suite
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ) : (
                <>
                  {/* Regression alert banner if regressions detected */}
                  {selectedRun.comparison &&
                    selectedRun.comparison.regressions.length > 0 && (
                      <div className="flex items-start justify-between gap-3 rounded-2xl border border-destructive/25 bg-destructive/5 p-4 text-xs text-navy-950">
                        <div className="flex items-start gap-2.5">
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                          <div>
                            <p className="font-semibold text-destructive">
                              {selectedRun.comparison.regressions.length}{" "}
                              regression
                              {selectedRun.comparison.regressions.length === 1
                                ? ""
                                : "s"}{" "}
                              detected vs previous run
                            </p>
                            <p className="mt-0.5 text-ink-600">
                              {selectedRun.comparison.regressions
                                .map((r) => r.caseName)
                                .join(" · ")}
                            </p>
                          </div>
                        </div>
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={() => setActiveTab("comparison")}
                        >
                          Inspect diff
                        </Button>
                      </div>
                    )}

                  {/* Per-suite score breakdown */}
                  {selectedRun.summary && selectedRun.summary.length > 0 && (
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm">
                          Suite breakdown
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="grid gap-3 sm:grid-cols-2">
                        {selectedRun.summary.map((suite) => {
                          const executed = suite.total - suite.skipped;
                          const isFiltered =
                            resultSuiteFilter === suite.suiteId;
                          return (
                            <button
                              key={suite.suiteId}
                              type="button"
                              onClick={() =>
                                setResultSuiteFilter(
                                  isFiltered ? "__all__" : suite.suiteId,
                                )
                              }
                              className={cn(
                                "rounded-xl p-3 text-left transition-all ring-1",
                                isFiltered
                                  ? "bg-brand-50 ring-brand-600/35"
                                  : "bg-surface/60 ring-navy-950/[0.04] hover:bg-surface",
                              )}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="truncate text-xs font-semibold text-navy-950">
                                  {suite.suiteName}
                                </span>
                                <span
                                  className={cn(
                                    "shrink-0 text-xs font-bold tabular-nums",
                                    suite.failed > 0
                                      ? "text-destructive"
                                      : "text-success-500",
                                  )}
                                >
                                  {suite.passed}/{executed}
                                </span>
                              </div>
                              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-tint">
                                <div
                                  className={cn(
                                    "h-full rounded-full transition-all",
                                    suite.failed > 0
                                      ? "bg-destructive"
                                      : "bg-success-500",
                                  )}
                                  style={{
                                    width: `${Math.min(100, Math.max(0, suite.avgScore))}%`,
                                  }}
                                />
                              </div>
                              <div className="mt-1.5 flex items-center justify-between text-[11px] text-ink-500 tabular-nums">
                                <span>
                                  Avg score {suite.avgScore}%
                                  {suite.skipped > 0
                                    ? ` · ${suite.skipped} skipped`
                                    : ""}
                                </span>
                                <span>{formatEvalDuration(suite.durationMs)}</span>
                              </div>
                            </button>
                          );
                        })}
                      </CardContent>
                    </Card>
                  )}

                  {/* Case-level filter bar + results */}
                  <Card>
                    <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <CardTitle className="text-sm">
                          Case assertions ({filteredResults.length})
                        </CardTitle>
                        <CardDescription className="text-xs">
                          Expand any case to inspect assertion rubrics, expected
                          vs. actual values, and payload snapshots.
                        </CardDescription>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(
                          [
                            { id: "all", label: "All" },
                            {
                              id: "failed",
                              label: `Failed (${selectedRun.failedCases})`,
                            },
                            {
                              id: "passed",
                              label: `Passed (${selectedRun.passedCases})`,
                            },
                            ...(selectedRun.skippedCases > 0
                              ? [
                                  {
                                    id: "skipped" as const,
                                    label: `Skipped (${selectedRun.skippedCases})`,
                                  },
                                ]
                              : []),
                          ] as const
                        ).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setResultFilter(f.id)}
                            className={cn(
                              "rounded-lg px-2.5 py-1 text-xs font-medium transition-colors",
                              resultFilter === f.id
                                ? "bg-navy-950 text-white"
                                : "bg-surface text-ink-600 hover:text-navy-950",
                            )}
                          >
                            {f.label}
                          </button>
                        ))}
                        {resultSuiteFilter !== "__all__" && (
                          <button
                            type="button"
                            onClick={() => setResultSuiteFilter("__all__")}
                            className="rounded-lg bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-600 hover:bg-brand-100"
                          >
                            Clear suite filter ×
                          </button>
                        )}
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      {filteredResults.length === 0 ? (
                        <p className="py-8 text-center text-xs text-ink-500">
                          No cases match the current filter.
                        </p>
                      ) : (
                        filteredResults.map((result) => {
                          const key = `${result.suiteId}::${result.caseId}`;
                          const isOpen = Boolean(expandedCases[key]);
                          return (
                            <EvalCaseRow
                              key={result.id ?? key}
                              result={result}
                              expanded={isOpen}
                              onToggle={() => toggleCaseExpanded(key)}
                            />
                          );
                        })
                      )}
                    </CardContent>
                  </Card>
                </>
              )}
            </TabsContent>

            {/* Tab 2: Suite Catalog */}
            <TabsContent value="catalog" className="space-y-4">
              {catalog.map((suite) => (
                <Card key={suite.id}>
                  <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle className="text-sm">{suite.name}</CardTitle>
                        <Badge
                          variant={
                            suite.category === "live_ai"
                              ? "default"
                              : "secondary"
                          }
                          className={
                            suite.category === "live_ai"
                              ? "bg-brand-600 text-white"
                              : undefined
                          }
                        >
                          {suite.category === "live_ai"
                            ? "Live AI"
                            : "Deterministic"}
                        </Badge>
                        <span className="font-mono text-[11px] text-ink-400">
                          {suite.id}
                        </span>
                      </div>
                      <CardDescription className="mt-1 text-xs">
                        {suite.description}
                      </CardDescription>
                    </div>
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={
                        running ||
                        (suite.category === "live_ai" && !aiProvider.configured)
                      }
                      onClick={() =>
                        triggerRun({
                          mode:
                            suite.category === "live_ai"
                              ? "live"
                              : "deterministic",
                          suiteId: suite.id,
                        })
                      }
                    >
                      <Play className="h-3 w-3" />
                      Run suite
                    </Button>
                  </CardHeader>
                  <CardContent>
                    <ul className="divide-y divide-border/70 rounded-xl bg-surface/50 px-3.5">
                      {suite.cases.map((c) => (
                        <li
                          key={c.id}
                          className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div>
                            <p className="text-xs font-semibold text-navy-950">
                              {c.name}
                            </p>
                            <p className="text-[11.5px] text-ink-600">
                              {c.description}
                            </p>
                          </div>
                          <div className="flex shrink-0 flex-wrap gap-1">
                            {c.tags.map((tag) => (
                              <span
                                key={tag}
                                className="rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-ink-500 ring-1 ring-navy-950/[0.06]"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              ))}
            </TabsContent>

            {/* Tab 3: Regression Diff */}
            <TabsContent value="comparison" className="space-y-4">
              {!selectedRun || !selectedRun.comparison ? (
                <Card>
                  <CardContent className="py-12 text-center text-xs text-ink-500">
                    <GitCompare className="mx-auto h-7 w-7 text-ink-300" />
                    <p className="mt-2 font-medium text-navy-950">
                      Need at least two completed runs to compute a diff
                    </p>
                    <p className="mt-1">
                      Trigger another eval run to compare pass-rate and score
                      changes case-by-case.
                    </p>
                  </CardContent>
                </Card>
              ) : (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm">
                      Comparison against previous completed run
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Pass rate delta:{" "}
                      <span className="font-semibold text-navy-950">
                        {selectedRun.comparison.passRateDelta >= 0 ? "+" : ""}
                        {selectedRun.comparison.passRateDelta}%
                      </span>{" "}
                      · Score delta:{" "}
                      <span className="font-semibold text-navy-950">
                        {selectedRun.comparison.avgScoreDelta >= 0 ? "+" : ""}
                        {selectedRun.comparison.avgScoreDelta} pts
                      </span>{" "}
                      · {selectedRun.comparison.unchangedCount} unchanged case
                      {selectedRun.comparison.unchangedCount === 1 ? "" : "s"}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4 text-xs">
                    {selectedRun.comparison.regressions.length === 0 &&
                    selectedRun.comparison.improvements.length === 0 ? (
                      <div className="rounded-xl bg-surface/60 px-4 py-6 text-center text-ink-600">
                        No regressions or significant score shifts compared to
                        the prior run.
                      </div>
                    ) : (
                      <>
                        {selectedRun.comparison.regressions.length > 0 && (
                          <div>
                            <p className="mb-2 font-semibold text-destructive">
                              Regressions (
                              {selectedRun.comparison.regressions.length})
                            </p>
                            <ul className="space-y-1.5">
                              {selectedRun.comparison.regressions.map((item) => (
                                <li
                                  key={`${item.suiteId}::${item.caseId}`}
                                  className="flex items-center justify-between rounded-xl bg-destructive/5 px-3.5 py-2.5 ring-1 ring-destructive/20"
                                >
                                  <div>
                                    <p className="font-semibold text-navy-950">
                                      {item.caseName}
                                    </p>
                                    <p className="text-[11px] text-ink-500">
                                      {item.suiteName}
                                    </p>
                                  </div>
                                  <div className="text-right tabular-nums">
                                    <p className="font-semibold text-destructive">
                                      {item.previousScore}% →{" "}
                                      {item.currentScore}% ({item.scoreDelta})
                                    </p>
                                    <p className="text-[10.5px] text-ink-500">
                                      {item.previousPassed ? "PASS" : "FAIL"} →{" "}
                                      {item.currentPassed ? "PASS" : "FAIL"}
                                    </p>
                                  </div>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {selectedRun.comparison.improvements.length > 0 && (
                          <div>
                            <p className="mb-2 font-semibold text-success-500">
                              Improvements (
                              {selectedRun.comparison.improvements.length})
                            </p>
                            <ul className="space-y-1.5">
                              {selectedRun.comparison.improvements.map(
                                (item) => (
                                  <li
                                    key={`${item.suiteId}::${item.caseId}`}
                                    className="flex items-center justify-between rounded-xl bg-success-500/8 px-3.5 py-2.5 ring-1 ring-success-500/20"
                                  >
                                    <div>
                                      <p className="font-semibold text-navy-950">
                                        {item.caseName}
                                      </p>
                                      <p className="text-[11px] text-ink-500">
                                        {item.suiteName}
                                      </p>
                                    </div>
                                    <div className="text-right tabular-nums">
                                      <p className="font-semibold text-success-500">
                                        {item.previousScore}% →{" "}
                                        {item.currentScore}% (+
                                        {item.scoreDelta})
                                      </p>
                                      <p className="text-[10.5px] text-ink-500">
                                        {item.previousPassed ? "PASS" : "FAIL"}{" "}
                                        → {item.currentPassed ? "PASS" : "FAIL"}
                                      </p>
                                    </div>
                                  </li>
                                ),
                              )}
                            </ul>
                          </div>
                        )}
                      </>
                    )}
                  </CardContent>
                </Card>
              )}
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}

function EvalCaseRow({
  result,
  expanded,
  onToggle,
}: {
  result: EvalCaseOutcome;
  expanded: boolean;
  onToggle: () => void;
}) {
  const passedAssertions = result.assertions.filter((a) => a.pass).length;
  const totalTokens = result.promptTokens + result.completionTokens;

  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl ring-1 transition-colors",
        result.skipped
          ? "bg-surface/40 ring-navy-950/[0.06]"
          : result.passed
            ? "bg-white ring-navy-950/[0.06]"
            : "bg-destructive/[0.025] ring-destructive/25",
      )}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left hover:bg-surface/40"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-ink-400" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-ink-400" />
          )}
          {result.skipped ? (
            <MinusCircle className="h-4 w-4 shrink-0 text-ink-400" />
          ) : result.passed ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-success-500" />
          ) : (
            <XCircle className="h-4 w-4 shrink-0 text-destructive" />
          )}
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-navy-950">
              {result.caseName}
            </p>
            <p className="truncate text-[11px] text-ink-500">
              {result.suiteName} · {passedAssertions}/{result.assertions.length}{" "}
              assertions
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-3 text-xs tabular-nums">
          <span className="hidden items-center gap-1 text-[11px] text-ink-400 sm:inline-flex">
            <Clock className="h-3 w-3" />
            {formatEvalDuration(result.durationMs)}
          </span>
          {totalTokens > 0 && (
            <span className="hidden font-mono text-[10.5px] text-ink-400 md:inline">
              {totalTokens.toLocaleString()} tok
            </span>
          )}
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[11px] font-semibold",
              result.skipped
                ? "bg-tint text-ink-500"
                : result.passed
                  ? "bg-success-500/10 text-success-500"
                  : "bg-destructive/10 text-destructive",
            )}
          >
            {result.skipped ? "Skipped" : `${result.score}%`}
          </span>
        </div>
      </button>

      {expanded && (
        <div className="space-y-3 border-t border-border/70 bg-paper/70 px-4 py-3 text-xs">
          {result.error && (
            <div className="rounded-lg bg-destructive/10 p-2.5 font-mono text-[11px] text-destructive">
              {result.error}
            </div>
          )}

          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">
              Assertions
            </p>
            {result.assertions.map((a, idx) => (
              <div
                key={`${a.name}-${idx}`}
                className="flex items-start justify-between gap-3 rounded-lg bg-white px-3 py-2 ring-1 ring-navy-950/[0.04]"
              >
                <div className="flex min-w-0 items-start gap-2">
                  {a.pass ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success-500" />
                  ) : (
                    <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-destructive" />
                  )}
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-medium text-navy-950">{a.name}</p>
                    {(a.expected !== undefined || a.actual !== undefined) && (
                      <p className="font-mono text-[11px] text-ink-500">
                        {a.expected !== undefined && (
                          <span>expected: {a.expected}</span>
                        )}
                        {a.expected !== undefined && a.actual !== undefined && (
                          <span> · </span>
                        )}
                        {a.actual !== undefined && (
                          <span>actual: {a.actual}</span>
                        )}
                      </p>
                    )}
                    {a.detail && (
                      <p className="text-[11px] text-ink-600">{a.detail}</p>
                    )}
                  </div>
                </div>
                <span className="shrink-0 rounded bg-surface px-1.5 py-0.5 font-mono text-[10px] text-ink-500">
                  w={a.weight}
                </span>
              </div>
            ))}
          </div>

          {(result.input || result.output) && (
            <div className="grid gap-3 md:grid-cols-2">
              {result.input && (
                <div>
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-400">
                    Input snapshot
                  </p>
                  <pre className="max-h-44 overflow-auto rounded-lg bg-surface p-2.5 font-mono text-[11px] text-ink-700">
                    {JSON.stringify(result.input, null, 2)}
                  </pre>
                </div>
              )}
              {result.output && (
                <div>
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-400">
                    Output snapshot
                  </p>
                  <pre className="max-h-44 overflow-auto rounded-lg bg-surface p-2.5 font-mono text-[11px] text-ink-700">
                    {JSON.stringify(result.output, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function DeltaPill({ delta, suffix }: { delta: number; suffix: string }) {
  if (delta === 0) {
    return (
      <span className="rounded-full bg-surface px-2 py-0.5 text-[11px] font-medium text-ink-500 tabular-nums">
        0{suffix}
      </span>
    );
  }
  const positive = delta > 0;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums",
        positive
          ? "bg-success-500/10 text-success-500"
          : "bg-destructive/10 text-destructive",
      )}
    >
      {positive ? (
        <ArrowUpRight className="h-3 w-3" />
      ) : (
        <ArrowDownRight className="h-3 w-3" />
      )}
      {positive ? "+" : ""}
      {delta}
      {suffix}
    </span>
  );
}
