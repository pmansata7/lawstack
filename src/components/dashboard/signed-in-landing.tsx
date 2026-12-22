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

interface SignedInLandingProps {
  orgName: string;
  orgType: string;
  role: string;
  aiReady: boolean;
  aiProviderLabel: string;
  cases: WorkspaceCaseSummary[];
  loadError: string | null;
}

export function SignedInLanding({
  orgName,
  orgType,
  role,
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
      {/* Editorial Signed-In Hero Band */}
      <section className="border-b border-navy-950/10 bg-ruled">
        <div className="mx-auto grid max-w-6xl items-start gap-10 px-6 py-10 sm:px-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.85fr)] lg:gap-12 lg:py-12">
          <div className="min-w-0">
            <p className="eyebrow">
              {orientation.eyebrow} · {orgName}
            </p>
            <h1 className="heading-serif mt-3 text-balance text-[34px] leading-[1.05] sm:text-[42px]">
              {cases.length > 0
                ? orientation.headlineActive
                : orientation.headlineEmpty}
            </h1>
            <p className="mt-4 max-w-xl text-pretty text-[15px] leading-[1.7] text-ink-600">
              {orientation.description}
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Button
                asChild
                className="h-10 rounded-md bg-navy-950 px-5 text-[13px] font-semibold text-white hover:bg-navy-900"
              >
                <Link href="/dashboard/cases/new">
                  <Plus className="h-4 w-4" />
                  Start a new matter
                </Link>
              </Button>

              <ExampleCaseButton
                label="Load Smith v. Acme (Example)"
                variant="outline"
                className="h-10 rounded-md border-navy-950/20 bg-paper px-4 text-[13px] font-semibold text-navy-950 hover:bg-tint"
                icon={<Sparkles className="h-3.5 w-3.5" />}
              />

              {!aiReady && (
                <Link
                  href="/settings/ai"
                  className="inline-flex items-center gap-1.5 px-2 text-[13px] font-semibold text-navy-950 underline decoration-navy-950/30 underline-offset-4 hover:decoration-navy-950"
                >
                  Connect AI provider
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>

            <dl className="mt-8 grid grid-cols-3 gap-4 border-t border-navy-950/10 pt-5 sm:gap-6">
              <div>
                <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-500">
                  Intake
                </dt>
                <dd className="mt-1 text-[13px] font-medium text-navy-950">
                  Narrative to claims
                </dd>
              </div>
              <div>
                <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-500">
                  Verification
                </dt>
                <dd className="mt-1 text-[13px] font-medium text-navy-950">
                  12(b)(6) gap audit
                </dd>
              </div>
              <div>
                <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-500">
                  Filing
                </dt>
                <dd className="mt-1 text-[13px] font-medium text-navy-950">
                  PDF, DOCX, or TXT
                </dd>
              </div>
            </dl>
          </div>

          {/* Right column: Workspace Docket Ledger */}
          <div className="border-hard bg-white shadow-hard">
            <div className="flex items-center justify-between border-b border-navy-950/10 bg-navy-950 px-4 py-3 text-white">
              <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/85">
                Workspace ledger
              </span>
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/70">
                {formatOrgTypeLabel(orgType)} · {formatRoleLabel(role)}
              </span>
            </div>

            <dl className="divide-y divide-navy-950/10 text-[13px]">
              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <dt className="flex items-center gap-2 text-ink-600">
                  <Cpu className="h-3.5 w-3.5 text-ink-400" />
                  AI engine
                </dt>
                <dd className="min-w-0 truncate font-mono text-[11px]">
                  <Link
                    href="/settings/ai"
                    className={cn(
                      "font-medium underline-offset-4 hover:underline",
                      aiReady ? "text-success-500" : "text-gold-400",
                    )}
                  >
                    {aiProviderLabel}
                  </Link>
                </dd>
              </div>

              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <dt className="flex items-center gap-2 text-ink-600">
                  <FolderOpen className="h-3.5 w-3.5 text-ink-400" />
                  Active matters
                </dt>
                <dd className="font-mono text-[12px] font-medium tabular-nums text-navy-950">
                  {metrics.caseCount}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <dt className="flex items-center gap-2 text-ink-600">
                  <FileText className="h-3.5 w-3.5 text-ink-400" />
                  Record logged
                </dt>
                <dd className="font-mono text-[12px] tabular-nums text-navy-950">
                  {metrics.factCount} facts · {metrics.evidenceCount} exhibits
                </dd>
              </div>

              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <dt className="flex items-center gap-2 text-ink-600">
                  <CheckCircle2 className="h-3.5 w-3.5 text-ink-400" />
                  Work product
                </dt>
                <dd className="font-mono text-[12px] tabular-nums text-navy-950">
                  {metrics.analysisCount} analyses · {metrics.draftCount} drafts
                </dd>
              </div>
            </dl>

            {/* Bottom focal panel: Resume latest matter OR Example file preview */}
            {latestCase ? (
              <div className="border-t border-navy-950/10 bg-tint px-4 py-3.5">
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-500">
                  Continue where you left off
                </p>
                <p className="mt-1 truncate font-serif text-[16px] font-semibold text-navy-950">
                  {latestCase.title}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-ink-600">
                  {formatCourtTypeLabel(latestCase.courtType)} ·{" "}
                  {formatCaseStatusLabel(latestCase.status)}
                </p>
                <Link
                  href={getCaseResumeHref(latestCase.id, latestCase.status)}
                  className="mt-3 inline-flex items-center gap-1.5 text-[12px] font-semibold text-navy-950 underline decoration-navy-950/35 underline-offset-4 hover:decoration-navy-950"
                >
                  Resume matter
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ) : (
              <div className="border-t border-navy-950/10 bg-tint px-4 py-3.5">
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-500">
                  Pre-built example file
                </p>
                <p className="mt-1 font-serif text-[16px] font-semibold text-navy-950">
                  {EXAMPLE_MATTER_PREVIEW.title}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-ink-600">
                  {EXAMPLE_MATTER_PREVIEW.court} · {EXAMPLE_MATTER_PREVIEW.claim}
                </p>
                <ul className="mt-2.5 space-y-1">
                  {EXAMPLE_MATTER_PREVIEW.highlights.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-1.5 text-[12px] text-ink-700"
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
      <div className="mx-auto max-w-6xl space-y-12 px-6 py-10 sm:px-8">
        {loadError && (
          <div
            role="alert"
            className="border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
          >
            {loadError}
          </div>
        )}

        {/* Active Matters Docket — prioritized when the workspace already has matters */}
        {cases.length > 0 && (
          <section aria-labelledby="active-docket-heading">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="eyebrow">Active docket</p>
                <h2
                  id="active-docket-heading"
                  className="heading-serif mt-1.5 text-[26px] leading-tight"
                >
                  Recent matters
                </h2>
              </div>
              <div className="flex items-center gap-3">
                <Link
                  href="/dashboard/cases"
                  className="inline-flex items-center gap-1 text-[13px] font-semibold text-navy-950 underline decoration-navy-950/30 underline-offset-4 hover:decoration-navy-950"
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
              <p className="eyebrow">Litigation workflow</p>
              <h2
                id="workflow-blueprint-heading"
                className="heading-serif mt-1.5 text-[26px] leading-tight"
              >
                Five stops from raw narrative to court filing.
              </h2>
              <p className="mt-2 text-[14px] leading-relaxed text-ink-600">
                Select any stop below to inspect what goes in, what Lawstack
                generates, and where to begin.
              </p>
            </div>
          </div>

          <div className="border border-navy-950/12 bg-white">
            <div
              role="tablist"
              aria-label="Lawstack five-stage litigation workflow"
              className="grid grid-cols-1 divide-y divide-navy-950/10 sm:grid-cols-5 sm:divide-x sm:divide-y-0"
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
                      "flex flex-col items-start px-4 py-4 text-left transition-colors",
                      isSelected
                        ? "bg-navy-950 text-white"
                        : "bg-white text-navy-950 hover:bg-tint/70",
                    )}
                  >
                    <span
                      className={cn(
                        "font-mono text-[11px] font-medium tabular-nums",
                        isSelected ? "text-white/70" : "text-ink-400",
                      )}
                    >
                      {stage.number}
                    </span>
                    <span className="mt-1.5 font-serif text-[16px] font-semibold leading-snug">
                      {stage.shortTitle}
                    </span>
                    <span
                      className={cn(
                        "mt-1 text-[12px] leading-snug",
                        isSelected ? "text-white/80" : "text-ink-600",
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
              className="grid gap-6 border-t border-navy-950/12 bg-tint/55 px-5 py-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.9fr)] lg:items-center lg:px-6"
            >
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-500">
                  Stop {activeStage.number} · {activeStage.shortTitle}
                </p>
                <h3 className="mt-1.5 font-serif text-[22px] font-semibold text-navy-950">
                  {activeStage.title}
                </h3>
                <p className="mt-2 max-w-2xl text-[14px] leading-[1.68] text-ink-700">
                  {activeStage.description}
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <Button
                    size="sm"
                    asChild
                    className="h-9 rounded-md bg-navy-950 px-4 text-[12px] font-semibold text-white hover:bg-navy-900"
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
                      className="h-9 text-[12px] font-semibold text-navy-950 hover:bg-tint"
                    />
                  )}
                </div>
              </div>

              <dl className="divide-y divide-navy-950/10 border border-navy-950/12 bg-white">
                <div className="px-4 py-3.5">
                  <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-500">
                    What goes in
                  </dt>
                  <dd className="mt-1 text-[13px] font-medium text-navy-950">
                    {activeStage.inputs}
                  </dd>
                </div>
                <div className="px-4 py-3.5">
                  <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-500">
                    What Lawstack produces
                  </dt>
                  <dd className="mt-1 text-[13px] font-medium text-navy-950">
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
            <p className="eyebrow">Workspace tools</p>
            <h2
              id="workspace-capabilities-heading"
              className="heading-serif mt-1.5 text-[26px] leading-tight"
            >
              Built to fit your docket and firm standards.
            </h2>
          </div>

          <div className="grid border border-navy-950/12 bg-white md:grid-cols-2">
            {PRODUCT_CAPABILITIES.map((cap, index) => (
              <article
                key={cap.id}
                className={cn(
                  "flex flex-col justify-between p-6",
                  index % 2 === 1 && "md:border-l md:border-navy-950/10",
                  index >= 2 && "border-t border-navy-950/10",
                  index === 1 && "border-t border-navy-950/10 md:border-t-0",
                )}
              >
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-500">
                    {cap.eyebrow}
                  </p>
                  <h3 className="mt-1.5 font-serif text-[20px] font-semibold text-navy-950">
                    {cap.title}
                  </h3>
                  <p className="mt-2 text-[14px] leading-[1.65] text-ink-600">
                    {cap.description}
                  </p>
                </div>
                <Link
                  href={cap.href}
                  className="mt-5 inline-flex w-fit items-center gap-1.5 text-[13px] font-semibold text-navy-950 underline decoration-navy-950/30 underline-offset-4 hover:decoration-navy-950"
                >
                  {cap.linkLabel}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </article>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
