import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Cpu,
  FlaskConical,
  FolderOpen,
  Users,
  XCircle,
} from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { getEvalCatalog } from "@/lib/evals/runner";
import { formatEvalDuration, roundScore } from "@/lib/evals/scoring";
import { resolveEvalProviderForOrg } from "@/lib/evals/service";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Admin — Lawstack",
  description: "Organization administration, AI readiness, and Lawstack evals.",
};

export const dynamic = "force-dynamic";

export default async function AdminHomePage() {
  const session = await getSession();
  if (!session) return null;

  const catalog = getEvalCatalog();
  const totalCatalogCases = catalog.reduce((sum, s) => sum + s.caseCount, 0);
  const deterministicCount = catalog
    .filter((s) => s.category === "deterministic")
    .reduce((sum, s) => sum + s.caseCount, 0);
  const liveAiCount = totalCatalogCases - deterministicCount;

  const [memberCount, caseCount, draftCount, resolvedProvider] =
    await Promise.all([
      prisma.orgMember.count({ where: { organizationId: session.orgId } }),
      prisma.case.count({ where: { organizationId: session.orgId } }),
      prisma.draft.count({ where: { case: { organizationId: session.orgId } } }),
      resolveEvalProviderForOrg(session.orgId),
    ]);

  let recentRuns: Array<{
    id: string;
    status: string;
    mode: string;
    suiteFilter: string | null;
    passRate: number;
    avgScore: number;
    passedCases: number;
    totalCases: number;
    skippedCases: number;
    durationMs: number;
    createdAt: Date;
  }> = [];
  let totalEvalRuns = 0;

  try {
    const [runs, count] = await Promise.all([
      prisma.evalRun.findMany({
        where: { organizationId: session.orgId },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          status: true,
          mode: true,
          suiteFilter: true,
          passRate: true,
          avgScore: true,
          passedCases: true,
          totalCases: true,
          skippedCases: true,
          durationMs: true,
          createdAt: true,
        },
      }),
      prisma.evalRun.count({ where: { organizationId: session.orgId } }),
    ]);
    recentRuns = runs;
    totalEvalRuns = count;
  } catch {
    // Allow overview page to render even if eval migrations are pending
  }

  const latestRun = recentRuns[0] ?? null;
  const completedRuns = recentRuns.filter(
    (r) => r.status === "PASSED" || r.status === "FAILED",
  );
  const rollingPassRate =
    completedRuns.length > 0
      ? roundScore(
          completedRuns.reduce((sum, r) => sum + r.passRate, 0) /
            completedRuns.length,
        )
      : null;

  return (
    <div className="mx-auto max-w-6xl space-y-8 p-6 sm:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="section-kicker">Admin</p>
          <h1 className="heading-display mt-1.5 text-[28px] sm:text-[32px]">
            Workspace administration
          </h1>
          <p className="mt-1.5 max-w-2xl text-[14.5px] leading-relaxed text-ink-600">
            Monitor Lawstack quality evaluations, AI provider routing, and
            organization usage for{" "}
            <span className="font-medium text-navy-950">{session.orgName}</span>.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Button asChild>
            <Link href="/admin/evals">
              <FlaskConical className="h-4 w-4" />
              Open Evals console
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/settings/ai">
              <Cpu className="h-4 w-4" />
              AI Provider
            </Link>
          </Button>
        </div>
      </div>

      {/* Key metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
              <FlaskConical className="h-3.5 w-3.5 text-brand-600" />
              Latest eval pass rate
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-heading text-3xl font-bold tracking-[-0.03em] text-navy-950 tabular-nums">
                {latestRun ? `${latestRun.passRate}%` : "—"}
              </p>
              {latestRun && (
                <Badge
                  variant={
                    latestRun.status === "PASSED" ? "secondary" : "destructive"
                  }
                  className={
                    latestRun.status === "PASSED"
                      ? "bg-success-500/10 text-success-500"
                      : undefined
                  }
                >
                  {latestRun.status}
                </Badge>
              )}
            </div>
            <p className="mt-1 text-xs text-ink-500">
              {totalEvalRuns > 0
                ? `${totalEvalRuns} total runs${rollingPassRate !== null ? ` · ${rollingPassRate}% recent avg` : ""}`
                : "No runs recorded yet"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
              <Cpu className="h-3.5 w-3.5 text-navy-950" />
              AI provider status
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="font-heading text-xl font-semibold tracking-[-0.02em] text-navy-950">
              {resolvedProvider.configured
                ? (resolvedProvider.providerName ?? "Configured")
                : "Not configured"}
            </p>
            <p className="mt-1 truncate font-mono text-xs text-ink-500">
              {resolvedProvider.modelName ?? "Add key in Settings → AI Provider"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
              <FolderOpen className="h-3.5 w-3.5 text-navy-950" />
              Organization matters
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="font-heading text-3xl font-bold tracking-[-0.03em] text-navy-950 tabular-nums">
              {caseCount}
            </p>
            <p className="mt-1 text-xs text-ink-500">
              {draftCount} drafted pleading{draftCount === 1 ? "" : "s"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
              <Users className="h-3.5 w-3.5 text-navy-950" />
              Org members
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="font-heading text-3xl font-bold tracking-[-0.03em] text-navy-950 tabular-nums">
              {memberCount}
            </p>
            <p className="mt-1 text-xs text-ink-500">
              Role: <span className="font-medium text-navy-950">{session.role}</span>
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Evals highlight + recent runs */}
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader className="flex flex-row items-start justify-between gap-4">
            <div>
              <CardTitle>Recent eval runs</CardTitle>
              <CardDescription className="mt-1">
                {catalog.length} suites · {deterministicCount} deterministic cases ·{" "}
                {liveAiCount} live AI benchmark cases
              </CardDescription>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href="/admin/evals">
                View all
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {recentRuns.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-surface/50 px-5 py-10 text-center">
                <p className="text-sm font-medium text-navy-950">
                  No evaluation runs recorded yet
                </p>
                <p className="mt-1 text-xs text-ink-500">
                  Run deterministic or live AI suites from the Evals console to
                  verify intake schemas, rule packs, and pleading review gates.
                </p>
                <div className="mt-4">
                  <Button asChild size="sm">
                    <Link href="/admin/evals">Run first eval</Link>
                  </Button>
                </div>
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {recentRuns.map((run) => {
                  const executed = run.totalCases - run.skippedCases;
                  return (
                    <li
                      key={run.id}
                      className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {run.status === "PASSED" ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-success-500" />
                        ) : (
                          <XCircle className="h-4 w-4 shrink-0 text-destructive" />
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Link
                              href={`/admin/evals?run=${run.id}`}
                              className="truncate text-sm font-medium text-navy-950 hover:underline"
                            >
                              {run.suiteFilter ?? `All ${run.mode} suites`}
                            </Link>
                            <Badge variant="outline" className="text-[10.5px]">
                              {run.mode}
                            </Badge>
                          </div>
                          <p className="text-xs text-ink-500">
                            {run.createdAt.toLocaleString()} ·{" "}
                            {formatEvalDuration(run.durationMs)}
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0 text-right tabular-nums">
                        <p className="text-sm font-semibold text-navy-950">
                          {run.passedCases}/{executed} ({run.passRate}%)
                        </p>
                        <p className="text-[11px] text-ink-500">
                          Score {run.avgScore}%
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Admin shortcuts</CardTitle>
            <CardDescription>
              Quality controls and workspace settings
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <AdminShortcut
              href="/admin/evals"
              title="Evaluation console"
              description="Run suites, inspect assertions, and track score regressions."
              icon={<FlaskConical className="h-4 w-4 text-brand-600" />}
            />
            <AdminShortcut
              href="/settings/ai"
              title="AI provider routing"
              description="Configure OpenAI, OpenRouter, Anthropic, or Bedrock keys."
              icon={<Cpu className="h-4 w-4 text-navy-950" />}
            />
            <AdminShortcut
              href="/settings/analytics"
              title="Workspace analytics"
              description="Review 30-day activation, drafting, and analysis events."
              icon={<BarChart3 className="h-4 w-4 text-navy-950" />}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function AdminShortcut({
  href,
  title,
  description,
  icon,
}: {
  href: string;
  title: string;
  description: string;
  icon: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="flex items-start justify-between gap-3 rounded-xl bg-surface/65 p-3.5 transition-colors hover:bg-surface"
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white shadow-2xs ring-1 ring-navy-950/[0.05]">
          {icon}
        </span>
        <div>
          <p className="text-sm font-semibold text-navy-950">{title}</p>
          <p className="mt-0.5 text-xs leading-relaxed text-ink-600">
            {description}
          </p>
        </div>
      </div>
      <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-ink-400" />
    </Link>
  );
}
