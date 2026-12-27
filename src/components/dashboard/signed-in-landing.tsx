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
  aggregateWorkspaceMetrics,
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

interface SignedInLandingProps {
  orgName: string;
  orgType: string;
  role: string;
  isSuperAdmin?: boolean;
  aiReady: boolean;
  aiProviderLabel: string;
  cases: WorkspaceCaseSummary[];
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
  loadError,
  orgMemberCount = 1,
  canInviteTeammates = false,
  initialOnboarding,
}: SignedInLandingProps) {
  const orientation = getOrgOrientationCopy(orgType);
  const metrics = aggregateWorkspaceMetrics(cases);
  const latestCase = pickPrimaryCase(cases);
  const recentCases = cases.slice(0, 6);
  const hasCases = cases.length > 0;

  return (
    <div className="min-h-full overflow-x-clip bg-paper">
      {/* Workspace Header Band */}
      <section className="relative overflow-hidden bg-paper">
        <div className="mx-auto max-w-6xl px-4 pt-7 pb-5 sm:px-8 sm:pt-10 sm:pb-6">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0">
              <p className="section-kicker break-words">
                {orientation.eyebrow} · {orgName}
              </p>
              <h1 className="heading-display mt-2 text-balance text-[26px] leading-[1.12] sm:text-[34px]">
                {hasCases
                  ? orientation.headlineActive
                  : orientation.headlineEmpty}
              </h1>
              {!hasCases && (
                <p className="mt-3 max-w-xl text-pretty text-[14.5px] leading-[1.65] text-ink-600 sm:text-[15px]">
                  {orientation.description}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
              <Button
                asChild
                className="h-10 w-full rounded-full bg-navy-950 px-5 text-[13.5px] font-semibold text-white shadow-xs hover:bg-navy-900 sm:w-auto"
              >
                <Link href="/dashboard/cases/new">
                  <Plus className="h-4 w-4" />
                  New matter
                </Link>
              </Button>

              {latestCase && (
                <Button
                  asChild
                  variant="outline"
                  className="h-10 w-full rounded-full border-navy-950/12 bg-white px-4.5 text-[13px] font-semibold text-navy-950 shadow-2xs hover:bg-surface sm:w-auto"
                >
                  <Link
                    href={getCaseResumeHref(latestCase.id, latestCase.status)}
                  >
                    Resume {latestCase.title.split(" (")[0]}
                    <ArrowRight className="ml-1.5 h-3.5 w-3.5 shrink-0" />
                  </Link>
                </Button>
              )}

              {!aiReady && isSuperAdmin && (
                <Link
                  href={SUPER_ADMIN_PATH}
                  className="inline-flex items-center justify-center gap-1.5 px-2 py-1.5 text-[13px] font-semibold text-brand-600 hover:underline sm:justify-start"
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
          <dl className="mt-6 grid grid-cols-2 overflow-hidden rounded-2xl border border-navy-950/[0.07] bg-white sm:grid-cols-4">
            <div className="min-w-0 border-b border-navy-950/[0.06] px-4 py-3.5 sm:border-b-0 sm:border-r">
              <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-500">
                <FolderOpen className="h-3.5 w-3.5 text-ink-400" aria-hidden />
                Active matters
              </dt>
              <dd className="mt-1 font-heading text-[22px] font-semibold tabular-nums tracking-tight text-navy-950">
                {metrics.caseCount}
              </dd>
            </div>

            <div className="min-w-0 border-b border-navy-950/[0.06] px-4 py-3.5 sm:border-b-0 sm:border-r">
              <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-500">
                <FileText className="h-3.5 w-3.5 text-ink-400" aria-hidden />
                Record logged
              </dt>
              <dd className="mt-1 truncate text-[13.5px] font-semibold tabular-nums text-navy-950">
                {metrics.factCount} facts · {metrics.evidenceCount} exhibits
              </dd>
            </div>

            <div className="min-w-0 border-r border-navy-950/[0.06] px-4 py-3.5 max-sm:border-b max-sm:border-r-0">
              <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-500">
                <CheckCircle2 className="h-3.5 w-3.5 text-ink-400" aria-hidden />
                Work product
              </dt>
              <dd className="mt-1 truncate text-[13.5px] font-semibold tabular-nums text-navy-950">
                {metrics.analysisCount} analyses · {metrics.draftCount} drafts
              </dd>
            </div>

            <div className="min-w-0 px-4 py-3.5">
              <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-500">
                <Cpu className="h-3.5 w-3.5 text-ink-400" aria-hidden />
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
              <p className="mt-0.5 truncate text-[11px] text-ink-500">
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
                View all {cases.length}{" "}
                {cases.length === 1 ? "matter" : "matters"}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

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

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {PRODUCT_CAPABILITIES.map((cap) => (
              <article
                key={cap.id}
                className="surface-card-interactive flex min-w-0 flex-col justify-between p-5"
              >
                <div className="min-w-0">
                  <p className="text-[12px] font-semibold text-brand-600">
                    {cap.eyebrow}
                  </p>
                  <h3 className="mt-1 font-heading text-[17px] font-semibold tracking-[-0.02em] text-navy-950">
                    {cap.title}
                  </h3>
                  <p className="mt-1.5 text-[13.5px] leading-[1.6] text-ink-600">
                    {cap.description}
                  </p>
                </div>
                <Link
                  href={cap.href}
                  className="group mt-4 inline-flex w-fit items-center gap-1.5 text-[13px] font-semibold text-navy-950 transition-colors hover:text-brand-600"
                >
                  {cap.linkLabel}
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" />
                </Link>
              </article>
            ))}
          </div>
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
