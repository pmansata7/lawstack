import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Cpu,
  FileText,
  FolderOpen,
  Plus,
  UserPlus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { DashboardCaseCard } from "@/components/dashboard/case-card";
import { DashboardHomeIntro } from "@/components/dashboard/dashboard-home";
import type { OnboardingPayload } from "@/components/dashboard/getting-started-panel";
import { cn } from "@/lib/utils";
import {
  PRODUCT_CAPABILITIES,
  WORKFLOW_STAGES,
  formatCaseStatusLabel,
  formatCourtTypeLabel,
  formatOrgTypeLabel,
  formatRoleLabel,
  getCaseResumeHref,
  getOrgOrientationCopy,
  pickPrimaryCase,
  type WorkspaceCaseSummary,
} from "@/lib/workspace/product-guide";
import { SUPER_ADMIN_PATH } from "@/lib/auth/super-admin";
import type { WorkspaceOrgMetrics } from "@/lib/workspace/org-metrics";

interface SignedInLandingProps {
  orgName: string;
  orgType: string;
  role: string;
  isSuperAdmin?: boolean;
  aiReady: boolean;
  aiProviderLabel: string;
  cases: WorkspaceCaseSummary[];
  workspaceMetrics?: WorkspaceOrgMetrics;
  totalCaseCount?: number;
  casesTruncated?: boolean;
  loadError: string | null;
  orgMemberCount?: number;
  canInviteTeammates?: boolean;
  initialOnboarding?: OnboardingPayload | null;
}

export function SignedInLanding({
  orgName,
  orgType,
  role,
  isSuperAdmin = false,
  aiReady,
  aiProviderLabel,
  cases,
  workspaceMetrics,
  totalCaseCount,
  casesTruncated = false,
  loadError,
  orgMemberCount = 1,
  canInviteTeammates = false,
  initialOnboarding,
}: SignedInLandingProps) {
  const orientation = getOrgOrientationCopy(orgType);
  const metrics = workspaceMetrics ?? {
    caseCount: cases.length,
    factCount: cases.reduce((n, c) => n + c.counts.facts, 0),
    evidenceCount: cases.reduce((n, c) => n + c.counts.evidence, 0),
    analysisCount: cases.reduce((n, c) => n + c.counts.analyses, 0),
    draftCount: cases.reduce((n, c) => n + c.counts.drafts, 0),
  };
  const latestCase = pickPrimaryCase(cases);
  const recentCases = cases.slice(0, 6);
  const hasCases = cases.length > 0;

  return (
    <div className="min-h-full overflow-x-clip bg-paper">
      {/* Command band — featured matter on navy when the docket has work */}
      <section
        className={cn(
          "relative overflow-hidden",
          hasCases ? "bg-navy-950 text-white" : "bg-paper",
        )}
      >
        <div className="mx-auto max-w-6xl px-4 pt-7 pb-6 sm:px-8 sm:pt-9 sm:pb-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0 flex-1">
              <p
                className={cn(
                  "section-kicker break-words",
                  hasCases && "text-white/55",
                )}
              >
                {orientation.eyebrow} · {orgName}
              </p>

              {hasCases && latestCase ? (
                <>
                  <p className="mt-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-white/50">
                    Active matter
                  </p>
                  <h1 className="heading-display mt-1 text-balance text-[26px] leading-[1.12] text-white sm:text-[32px]">
                    {latestCase.title.split(" (")[0]}
                  </h1>
                  <p className="mt-2 text-[14px] text-white/65">
                    {formatCaseStatusLabel(latestCase.status)} ·{" "}
                    {formatCourtTypeLabel(latestCase.courtType)} ·{" "}
                    {metrics.factCount} facts on record
                  </p>
                </>
              ) : (
                <>
                  <h1 className="heading-display mt-2 text-balance text-[26px] leading-[1.12] sm:text-[34px]">
                    {orientation.headlineEmpty}
                  </h1>
                  <p className="mt-3 max-w-xl text-pretty text-[14.5px] leading-[1.65] text-ink-600 sm:text-[15px]">
                    {orientation.description}
                  </p>
                </>
              )}
            </div>

            <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
              {latestCase && hasCases && (
                <Button
                  asChild
                  className="h-10 w-full rounded-full bg-white px-5 text-[13.5px] font-semibold text-navy-950 shadow-xs hover:bg-brand-50 sm:w-auto"
                >
                  <Link
                    href={getCaseResumeHref(latestCase.id, latestCase.status)}
                    prefetch
                  >
                    Open matter
                    <ArrowRight className="ml-1.5 h-3.5 w-3.5 shrink-0" />
                  </Link>
                </Button>
              )}

              <Button
                asChild
                variant={hasCases ? "outline" : "default"}
                className={cn(
                  "h-10 w-full rounded-full px-5 text-[13.5px] font-semibold sm:w-auto",
                  hasCases
                    ? "border-white/25 bg-transparent text-white hover:bg-white/10 hover:text-white"
                    : "bg-navy-950 text-white shadow-xs hover:bg-navy-900",
                )}
              >
                <Link href="/dashboard/cases/new" prefetch>
                  <Plus className="h-4 w-4" />
                  New matter
                </Link>
              </Button>

              {!aiReady && isSuperAdmin && (
                <Link
                  href={SUPER_ADMIN_PATH}
                  prefetch
                  className={cn(
                    "inline-flex items-center justify-center gap-1.5 px-2 py-1.5 text-[13px] font-semibold hover:underline sm:justify-start",
                    hasCases ? "text-brand-200" : "text-brand-600",
                  )}
                >
                  Configure platform AI
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
          </div>

          {canInviteTeammates && orgMemberCount <= 1 && (
            <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-brand-200/80 bg-brand-50/50 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-navy-950">
                  Bring your team into Lawstack
                </p>
                <p className="mt-0.5 text-[13px] text-ink-600">
                  Invite co-counsel or paralegals to share matters, assign
                  tasks, and tag each other in draft review comments.
                </p>
              </div>
              <Button
                asChild
                size="sm"
                className="shrink-0 rounded-full bg-navy-950 hover:bg-navy-900"
              >
                <Link href="/settings/team">
                  <UserPlus className="mr-1.5 h-3.5 w-3.5" />
                  Invite teammate
                </Link>
              </Button>
            </div>
          )}

          {/* Workspace metrics — single docket strip */}
          <dl
            className={cn(
              "mt-6 grid grid-cols-2 overflow-hidden rounded-2xl border sm:grid-cols-4 [&>div]:border-b [&>div]:border-r [&>div]:px-4 [&>div]:py-3.5 max-sm:[&>div:nth-child(odd)]:border-r-0 sm:[&>div]:border-b-0 sm:[&>div:nth-child(4)]:border-r-0 max-sm:[&>div:nth-child(3)]:border-b max-sm:[&>div:nth-child(4)]:border-r-0",
              hasCases
                ? "border-white/12 bg-white/6 [&>div]:border-white/10 [&_dt]:text-white/55 [&_dd]:text-white [&_dt_svg]:text-white/45"
                : "border-navy-950/[0.07] bg-white [&>div]:border-navy-950/[0.06] [&_dt]:text-ink-500 [&_dd]:text-navy-950 [&_dt_svg]:text-ink-400",
            )}
          >
            <div className="min-w-0">
              <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.04em]">
                <FolderOpen className="h-3.5 w-3.5" aria-hidden />
                Active matters
              </dt>
              <dd className="mt-1 font-heading text-[22px] font-semibold tabular-nums tracking-tight">
                {metrics.caseCount}
              </dd>
            </div>

            <div className="min-w-0">
              <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.04em]">
                <FileText className="h-3.5 w-3.5" aria-hidden />
                Record logged
              </dt>
              <dd className="mt-1 truncate text-[13.5px] font-semibold tabular-nums">
                {metrics.factCount} facts · {metrics.evidenceCount} exhibits
              </dd>
            </div>

            <div className="min-w-0">
              <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.04em]">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                Work product
              </dt>
              <dd className="mt-1 truncate text-[13.5px] font-semibold tabular-nums">
                {metrics.analysisCount} analyses · {metrics.draftCount} drafts
              </dd>
            </div>

            <div className="min-w-0">
              <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.04em]">
                <Cpu className="h-3.5 w-3.5" aria-hidden />
                AI engine
              </dt>
              <dd className="mt-1 truncate text-[13.5px] font-semibold">
                {isSuperAdmin ? (
                  <Link
                    href={SUPER_ADMIN_PATH}
                    className={cn(
                      "hover:underline",
                      aiReady ? "text-success-500" : "text-gold-400",
                    )}
                  >
                    {aiProviderLabel}
                  </Link>
                ) : (
                  <span
                    className={aiReady ? "text-success-500" : "text-ink-500"}
                  >
                    {aiReady ? "Ready" : "Unavailable"}
                  </span>
                )}
              </dd>
              <p
                className={cn(
                  "mt-0.5 truncate text-[11px]",
                  hasCases ? "text-white/50" : "text-ink-500",
                )}
              >
                {formatOrgTypeLabel(orgType)} · {formatRoleLabel(role)}
              </p>
            </div>
          </dl>
        </div>
      </section>

      {/* Main Content Body */}
      <div className="mx-auto max-w-6xl space-y-8 px-4 py-4 sm:space-y-10 sm:px-8 sm:py-6 lg:pb-14">
        {loadError && (
          <div
            role="alert"
            className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive"
          >
            {loadError}
          </div>
        )}

        {/* Active Matters Docket — front and center when the workspace has matters */}
        {hasCases && (
          <section aria-labelledby="active-docket-heading">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="section-kicker">Active docket</p>
                <h2
                  id="active-docket-heading"
                  className="heading-display mt-1 text-[21px] leading-tight sm:text-[24px]"
                >
                  Recent matters
                </h2>
              </div>
              <Link
                href="/dashboard/cases"
                className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-navy-950 transition-colors hover:text-brand-600"
              >
                View all{" "}
                {casesTruncated && totalCaseCount != null
                  ? totalCaseCount
                  : cases.length}{" "}
                {(casesTruncated && totalCaseCount != null
                  ? totalCaseCount
                  : cases.length) === 1
                  ? "matter"
                  : "matters"}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            {casesTruncated && totalCaseCount != null && (
              <p className="mb-4 text-[13px] text-ink-600">
                Listing capped at the {cases.length} most recently updated matters (
                {totalCaseCount} total). Search in the full directory.
              </p>
            )}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {recentCases.map((item) => (
                <DashboardCaseCard
                  key={item.id}
                  id={item.id}
                  title={item.title}
                  status={item.status}
                  courtType={item.courtType}
                  jurisdiction={item.jurisdiction}
                  counts={item.counts}
                />
              ))}
            </div>
          </section>
        )}

        {/* Onboarding Checklist (renders only when incomplete and not dismissed by this user) */}
        <DashboardHomeIntro initialOnboarding={initialOnboarding} />

        {/* Compact 5-Stage Reference — only shown for brand-new workspaces with no matters yet */}
        {!hasCases && (
          <section aria-labelledby="workflow-blueprint-heading">
            <div className="mb-4 max-w-2xl">
              <p className="section-kicker">How matters progress</p>
              <h2
                id="workflow-blueprint-heading"
                className="heading-display mt-1 text-[21px] leading-tight sm:text-[24px]"
              >
                Five stops from intake to filing.
              </h2>
            </div>

            <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {WORKFLOW_STAGES.map((stage) => (
                <li
                  key={stage.id}
                  className="surface-card flex flex-col justify-between p-4"
                >
                  <div>
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-surface text-[11px] font-semibold tabular-nums text-navy-950">
                      {stage.number}
                    </span>
                    <h3 className="mt-2.5 font-heading text-[15px] font-semibold text-navy-950">
                      {stage.shortTitle}
                    </h3>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-ink-600">
                      {stage.railSummary}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}

        {/* Quick Workspace Tools */}
        <section aria-labelledby="workspace-capabilities-heading">
          <div className="mb-4">
            <p className="section-kicker">Workspace tools</p>
            <h2
              id="workspace-capabilities-heading"
              className="heading-display mt-1 text-[21px] leading-tight sm:text-[24px]"
            >
              Intake, templates, and connectors
            </h2>
          </div>

          <ul className="divide-y divide-navy-950/[0.06] rounded-2xl border border-navy-950/[0.07] bg-white">
            {PRODUCT_CAPABILITIES.map((cap) => (
              <li key={cap.id}>
                <Link
                  href={cap.href}
                  prefetch
                  className="group flex items-center justify-between gap-4 px-4 py-3.5 transition-colors hover:bg-paper sm:px-5"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-brand-600">
                      {cap.eyebrow}
                    </p>
                    <p className="mt-0.5 font-heading text-[15px] font-semibold text-navy-950">
                      {cap.title}
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-ink-400 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-600" />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {latestCase && (
          <p className="text-xs text-ink-400">
            Latest active file: {latestCase.title} (
            {formatCourtTypeLabel(latestCase.courtType)} ·{" "}
            {formatCaseStatusLabel(latestCase.status)})
          </p>
        )}
      </div>
    </div>
  );
}
