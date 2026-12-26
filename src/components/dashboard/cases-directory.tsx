"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { FolderOpen, Plus, Search, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DashboardCaseCard } from "@/components/dashboard/case-card";
import { ExampleCaseButton } from "@/components/dashboard/example-case-button";
import { cn } from "@/lib/utils";
import {
  formatCaseStatusLabel,
  type WorkspaceCaseSummary,
} from "@/lib/workspace/product-guide";

const STATUS_FILTERS = [
  "ALL",
  "SETUP",
  "FACTS",
  "ANALYSIS",
  "DRAFTING",
  "REVIEW",
  "FILED",
] as const;

type StatusFilter = (typeof STATUS_FILTERS)[number];

interface CasesDirectoryProps {
  orgName: string;
  cases: WorkspaceCaseSummary[];
  loadError: string | null;
}

export function CasesDirectory({
  orgName,
  cases,
  loadError,
}: CasesDirectoryProps) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cases.filter((item) => {
      if (statusFilter !== "ALL" && item.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.jurisdiction.toLowerCase().includes(q) ||
        item.courtType.toLowerCase().includes(q) ||
        formatCaseStatusLabel(item.status).toLowerCase().includes(q)
      );
    });
  }, [cases, query, statusFilter]);

  return (
    <div className="min-h-full overflow-x-clip bg-paper">
      <section className="bg-paper">
        <div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-4 px-4 pt-7 pb-4 sm:px-8 sm:pt-10">
          <div className="min-w-0">
            <p className="section-kicker break-words">Docket directory · {orgName}</p>
            <h1 className="heading-display mt-2 text-[26px] leading-tight sm:text-[34px]">
              Matters
            </h1>
            <p className="mt-1.5 text-[14px] text-ink-600 sm:text-[14.5px]">
              {cases.length} {cases.length === 1 ? "matter" : "matters"} across
              your organization. Click any file to pick up at its active stage.
            </p>
          </div>
          <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
            {cases.length === 0 && (
              <ExampleCaseButton
                label="Load example matter"
                variant="outline"
                className="h-10 w-full rounded-full border-navy-950/12 bg-white px-4 text-[13px] font-semibold text-navy-950 shadow-2xs hover:bg-surface sm:h-9 sm:w-auto"
                icon={<Sparkles className="h-3.5 w-3.5" />}
              />
            )}
            <Button
              asChild
              className="h-10 w-full rounded-full bg-navy-950 px-4.5 text-[13px] font-semibold text-white shadow-xs hover:bg-navy-900 sm:h-9 sm:w-auto"
            >
              <Link href="/dashboard/cases/new">
                <Plus className="h-4 w-4" />
                New matter
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-5 px-4 py-5 sm:space-y-6 sm:px-8 sm:py-6">
        {loadError && (
          <div
            role="alert"
            className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive"
          >
            {loadError}
          </div>
        )}

        {cases.length > 0 && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-400" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search title, court, or jurisdiction"
                aria-label="Search matters"
                className="h-10 rounded-xl border-navy-950/10 bg-white pl-10 text-base shadow-2xs md:text-[13.5px]"
              />
            </div>

            <div
              role="group"
              aria-label="Filter matters by stage"
              className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar sm:flex-wrap sm:overflow-visible sm:pb-0"
            >
              {STATUS_FILTERS.map((status) => {
                const active = statusFilter === status;
                return (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusFilter(status)}
                    className={cn(
                      "shrink-0 rounded-full px-3.5 py-2 text-[12.5px] font-medium transition-all sm:py-1.5 sm:text-[12px]",
                      active
                        ? "bg-navy-950 text-white shadow-xs"
                        : "bg-surface text-ink-600 hover:bg-tint hover:text-navy-950",
                    )}
                  >
                    {status === "ALL" ? "All" : formatCaseStatusLabel(status)}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {cases.length === 0 ? (
          <div className="surface-card-lg px-5 py-12 text-center sm:px-6 sm:py-16">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
              <FolderOpen className="h-6 w-6" />
            </div>
            <h2 className="font-heading text-xl font-semibold tracking-[-0.02em] text-navy-950">
              No matters on the docket yet
            </h2>
            <p className="mx-auto mt-2 max-w-md text-[14.5px] leading-relaxed text-ink-600">
              Start a new matter from a client narrative, or load the pre-built
              Smith v. Acme Corp. federal file to walk through all five stages.
            </p>
            <div className="mt-6 flex flex-col justify-center gap-2.5 sm:flex-row sm:flex-wrap sm:gap-3">
              <Button
                asChild
                className="h-11 w-full rounded-full bg-navy-950 px-5.5 text-[13.5px] font-semibold text-white shadow-xs hover:bg-navy-900 sm:h-10 sm:w-auto"
              >
                <Link href="/dashboard/cases/new">
                  <Plus className="h-4 w-4" />
                  Create your first matter
                </Link>
              </Button>
              <ExampleCaseButton
                label="Load Smith v. Acme (Example)"
                variant="outline"
                className="h-11 w-full rounded-full border-navy-950/12 bg-white px-5 text-[13.5px] font-semibold text-navy-950 shadow-2xs hover:bg-surface sm:h-10 sm:w-auto"
                icon={<Sparkles className="h-3.5 w-3.5" />}
              />
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="surface-card px-5 py-10 text-center sm:px-6 sm:py-12">
            <p className="font-heading text-lg font-semibold text-navy-950">
              No matters match your filter
            </p>
            <p className="mt-1 text-sm text-ink-600">
              Clear your search or switch the stage filter to view all{" "}
              {cases.length} matters.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-4 rounded-full px-4"
              onClick={() => {
                setQuery("");
                setStatusFilter("ALL");
              }}
            >
              Reset filters
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((item) => (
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
        )}
      </div>
    </div>
  );
}
