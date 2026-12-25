"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Cpu,
  FileText,
  FolderOpen,
  Plus,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { DashboardCaseCard } from "@/components/dashboard/case-card";
import { DashboardHomeIntro } from "@/components/dashboard/dashboard-home";
import { ExampleCaseButton } from "@/components/dashboard/example-case-button";
import { cn } from "@/lib/utils";
import {
  EXAMPLE_MATTER_PREVIEW,
  PRODUCT_CAPABILITIES,
  WORKFLOW_STAGES,
  aggregateWorkspaceMetrics,
  formatCaseStatusLabel,
  formatCourtTypeLabel,
  formatOrgTypeLabel,
  formatRoleLabel,
  getCaseResumeHref,
  getOrgOrientationCopy,
  getStageHref,
  type WorkflowStageId,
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
}: SignedInLandingProps) {
  const [activeStageId, setActiveStageId] = useState<WorkflowStageId>("setup");

  const orientation = getOrgOrientationCopy(orgType);
  const metrics = aggregateWorkspaceMetrics(cases);
  const latestCase = cases[0] ?? null;
  const recentCases = cases.slice(0, 6);
  const activeStage =
    WORKFLOW_STAGES.find((stage) => stage.id === activeStageId) ??
    WORKFLOW_STAGES[0];

  return (
    <div className="min-h-full bg-paper">
      {/* Calm Signed-In Hero Band */}
      <section className="relative overflow-hidden bg-paper">
        <div className="mx-auto grid max-w-6xl items-start gap-10 px-6 pt-10 pb-8 sm:px-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.85fr)] lg:gap-12 lg:pt-12 lg:pb-10">
          <div className="min-w-0">
            <p className="section-kicker">
              {orientation.eyebrow} · {orgName}
            </p>
            <h1 className="heading-display mt-3 text-balance text-[32px] leading-[1.08] sm:text-[40px]">
              {cases.length > 0
                ? orientation.headlineActive
                : orientation.headlineEmpty}
            </h1>
            <p className="mt-4 max-w-xl text-pretty text-[15.5px] leading-[1.68] text-ink-600">
              {orientation.description}
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Button
                asChild
                className="h-10 rounded-full bg-navy-950 px-5.5 text-[13.5px] font-semibold text-white shadow-xs hover:bg-navy-900"
              >
                <Link href="/dashboard/cases/new">
                  <Plus className="h-4 w-4" />
                  Start a new matter
                </Link>
              </Button>

              <ExampleCaseButton
                label="Load Smith v. Acme (Example)"
                variant="outline"
                className="h-10 rounded-full border-navy-950/12 bg-white px-5 text-[13.5px] font-semibold text-navy-950 shadow-2xs hover:bg-surface"
                icon={<Sparkles className="h-3.5 w-3.5" />}
              />

              {!aiReady && isSuperAdmin && (
                <Link
                  href={SUPER_ADMIN_PATH}
                  className="inline-flex items-center gap-1.5 px-2 text-[13.5px] font-semibold text-brand-600 hover:underline"
                >
                  Configure AI keys
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>

            <dl className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
              {[
                { term: "Intake", detail: "Narrative to claims" },
                { term: "Verification", detail: "12(b)(6) gap audit" },
                { term: "Filing", detail: "PDF, DOCX, or TXT" },
              ].map((item) => (
                <div
                  key={item.term}
                  className="rounded-2xl bg-surface/85 px-4 py-3"
                >
                  <dt className="text-[11px] font-semibold text-ink-500">
                    {item.term}
                  </dt>
                  <dd className="mt-0.5 text-[13px] font-semibold text-navy-950">
                    {item.detail}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Right column: Floating Workspace Overview Card */}
          <div className="surface-card-lg overflow-hidden p-2">
            <div className="rounded-2xl bg-navy-950 px-5 py-3.5 text-white">
              <div className="flex items-center justify-between gap-2">
                <span className="font-heading text-[13px] font-semibold text-white">
                  Workspace overview
                </span>
                <span className="rounded-full bg-white/12 px-2.5 py-0.5 text-[11px] font-medium text-white/85">
                  {formatOrgTypeLabel(orgType)} · {formatRoleLabel(role)}
                </span>
              </div>
            </div>

            <dl className="space-y-1.5 px-2 py-3 text-[13px]">
              <div className="flex items-center justify-between gap-4 rounded-xl bg-paper px-3.5 py-2.5">
                <dt className="flex items-center gap-2 text-ink-600">
                  <Cpu className="h-3.5 w-3.5 text-ink-400" />
                  AI engine
                </dt>
                <dd className="min-w-0 truncate text-[12px] font-semibold">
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
              </div>

              <div className="flex items-center justify-between gap-4 rounded-xl bg-paper px-3.5 py-2.5">
                <dt className="flex items-center gap-2 text-ink-600">
                  <FolderOpen className="h-3.5 w-3.5 text-ink-400" />
                  Active matters
                </dt>
                <dd className="text-[12.5px] font-semibold tabular-nums text-navy-950">
                  {metrics.caseCount}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-4 rounded-xl bg-paper px-3.5 py-2.5">
                <dt className="flex items-center gap-2 text-ink-600">
                  <FileText className="h-3.5 w-3.5 text-ink-400" />
                  Record logged
                </dt>
                <dd className="text-[12.5px] font-medium tabular-nums text-navy-950">
                  {metrics.factCount} facts · {metrics.evidenceCount} exhibits
                </dd>
              </div>

              <div className="flex items-center justify-between gap-4 rounded-xl bg-paper px-3.5 py-2.5">
                <dt className="flex items-center gap-2 text-ink-600">
                  <CheckCircle2 className="h-3.5 w-3.5 text-ink-400" />
                  Work product
                </dt>
                <dd className="text-[12.5px] font-medium tabular-nums text-navy-950">
                  {metrics.analysisCount} analyses · {metrics.draftCount} drafts
                </dd>
              </div>
            </dl>

            {/* Bottom focal panel: Resume latest matter OR Example file preview */}
            {latestCase ? (
              <div className="rounded-2xl bg-surface px-4 py-4">
                <p className="text-[11px] font-semibold text-ink-500">
                  Continue where you left off
                </p>
                <p className="mt-1 truncate font-heading text-[16px] font-semibold text-navy-950">
                  {latestCase.title}
                </p>
                <p className="mt-0.5 text-[12px] text-ink-500">
                  {formatCourtTypeLabel(latestCase.courtType)} ·{" "}
                  {formatCaseStatusLabel(latestCase.status)}
                </p>
                <Link
                  href={getCaseResumeHref(latestCase.id, latestCase.status)}
                  className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-brand-600 hover:underline"
                >
                  Resume matter
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ) : (
              <div className="rounded-2xl bg-surface px-4 py-4">
                <p className="text-[11px] font-semibold text-ink-500">
                  Pre-built example file
                </p>
                <p className="mt-1 font-heading text-[16px] font-semibold text-navy-950">
                  {EXAMPLE_MATTER_PREVIEW.title}
                </p>
                <p className="mt-0.5 text-[12px] text-ink-500">
                  {EXAMPLE_MATTER_PREVIEW.court} · {EXAMPLE_MATTER_PREVIEW.claim}
                </p>
                <ul className="mt-2.5 space-y-1.5">
                  {EXAMPLE_MATTER_PREVIEW.highlights.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2 text-[12px] text-ink-700"
                    >
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success-500" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Main Content Body */}
      <div className="mx-auto max-w-6xl space-y-12 px-6 py-8 sm:px-8 lg:pb-14">
        {loadError && (
          <div
            role="alert"
            className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive"
          >
            {loadError}
          </div>
        )}

        {/* Active Matters Docket — prioritized when the workspace already has matters */}
        {cases.length > 0 && (
          <section aria-labelledby="active-docket-heading">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="section-kicker">Active docket</p>
                <h2
                  id="active-docket-heading"
                  className="heading-display mt-1 text-[26px] leading-tight"
                >
                  Recent matters
                </h2>
              </div>
              <div className="flex items-center gap-3">
                <Link
                  href="/dashboard/cases"
                  className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-navy-950 transition-colors hover:text-brand-600"
                >
                  View all {cases.length}{" "}
                  {cases.length === 1 ? "matter" : "matters"}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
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

        {/* Onboarding Checklist (renders only when incomplete and not dismissed) */}
        <DashboardHomeIntro />

        {/* Interactive 5-Stage Litigation Workflow Blueprint */}
        <section aria-labelledby="workflow-blueprint-heading">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="section-kicker">Litigation workflow</p>
              <h2
                id="workflow-blueprint-heading"
                className="heading-display mt-1 text-[26px] leading-tight"
              >
                Five stops from raw narrative to court filing.
              </h2>
              <p className="mt-2 text-[14.5px] leading-relaxed text-ink-600">
                Select any stop below to inspect what goes in, what Lawstack
                generates, and where to begin.
              </p>
            </div>
          </div>

          <div className="surface-card-lg p-3 sm:p-4">
            <div
              role="tablist"
              aria-label="Lawstack five-stage litigation workflow"
              className="grid grid-cols-1 gap-2 sm:grid-cols-5"
            >
              {WORKFLOW_STAGES.map((stage) => {
                const isSelected = stage.id === activeStage.id;
                return (
                  <button
                    key={stage.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    aria-controls={`stage-panel-${stage.id}`}
                    id={`stage-tab-${stage.id}`}
                    onClick={() => setActiveStageId(stage.id)}
                    className={cn(
                      "flex flex-col items-start rounded-2xl px-4 py-3.5 text-left transition-all",
                      isSelected
                        ? "bg-navy-950 text-white shadow-xs"
                        : "bg-paper text-navy-950 hover:bg-surface",
                    )}
                  >
                    <span
                      className={cn(
                        "inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums",
                        isSelected
                          ? "bg-white/15 text-white"
                          : "bg-tint text-ink-600",
                      )}
                    >
                      {stage.number}
                    </span>
                    <span className="mt-2.5 font-heading text-[15px] font-semibold leading-snug">
                      {stage.shortTitle}
                    </span>
                    <span
                      className={cn(
                        "mt-1 text-[12px] leading-snug",
                        isSelected ? "text-white/75" : "text-ink-500",
                      )}
                    >
                      {stage.railSummary}
                    </span>
                  </button>
                );
              })}
            </div>

            <div
              role="tabpanel"
              id={`stage-panel-${activeStage.id}`}
              aria-labelledby={`stage-tab-${activeStage.id}`}
              className="mt-3 grid gap-6 rounded-2xl bg-surface/75 p-5 sm:p-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.9fr)] lg:items-center"
            >
              <div>
                <p className="text-[12px] font-semibold text-brand-600">
                  Stop {activeStage.number} · {activeStage.shortTitle}
                </p>
                <h3 className="mt-1.5 font-heading text-[21px] font-semibold tracking-[-0.02em] text-navy-950">
                  {activeStage.title}
                </h3>
                <p className="mt-2 max-w-2xl text-[14.5px] leading-[1.68] text-ink-600">
                  {activeStage.description}
                </p>
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <Button
                    size="sm"
                    asChild
                    className="h-9 rounded-full bg-navy-950 px-5 text-[12.5px] font-semibold text-white hover:bg-navy-900"
                  >
                    <Link href={getStageHref(activeStage.id, latestCase?.id)}>
                      {latestCase
                        ? `Open ${activeStage.shortTitle} in ${latestCase.title.split(" (")[0]}`
                        : activeStage.ctaLabel}
                      <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                    </Link>
                  </Button>
                  {cases.length === 0 && (
                    <ExampleCaseButton
                      label="Or explore example matter"
                      variant="ghost"
                      size="sm"
                      className="h-9 rounded-full text-[12.5px] font-semibold text-navy-950 hover:bg-white/80"
                    />
                  )}
                </div>
              </div>

              <dl className="space-y-2.5">
                <div className="rounded-2xl bg-white p-4 shadow-2xs">
                  <dt className="text-[11px] font-semibold text-ink-400">
                    What goes in
                  </dt>
                  <dd className="mt-1 text-[13.5px] font-medium text-navy-950">
                    {activeStage.inputs}
                  </dd>
                </div>
                <div className="rounded-2xl bg-white p-4 shadow-2xs">
                  <dt className="text-[11px] font-semibold text-ink-400">
                    What Lawstack produces
                  </dt>
                  <dd className="mt-1 text-[13.5px] font-medium text-navy-950">
                    {activeStage.outputs}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </section>

        {/* Workspace Capabilities Grid */}
        <section aria-labelledby="workspace-capabilities-heading">
          <div className="mb-5">
            <p className="section-kicker">Workspace tools</p>
            <h2
              id="workspace-capabilities-heading"
              className="heading-display mt-1 text-[26px] leading-tight"
            >
              Built to fit your docket and firm standards.
            </h2>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {PRODUCT_CAPABILITIES.map((cap) => (
              <article
                key={cap.id}
                className="surface-card-interactive flex flex-col justify-between p-6"
              >
                <div>
                  <p className="text-[12px] font-semibold text-brand-600">
                    {cap.eyebrow}
                  </p>
                  <h3 className="mt-1.5 font-heading text-[19px] font-semibold tracking-[-0.02em] text-navy-950">
                    {cap.title}
                  </h3>
                  <p className="mt-2 text-[14px] leading-[1.65] text-ink-600">
                    {cap.description}
                  </p>
                </div>
                <Link
                  href={cap.href}
                  className="group mt-5 inline-flex w-fit items-center gap-1.5 text-[13.5px] font-semibold text-navy-950 transition-colors hover:text-brand-600"
                >
                  {cap.linkLabel}
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </Link>
              </article>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
