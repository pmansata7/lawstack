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
    <div className="min-h-full bg-paper">
      <section className="border-b border-navy-950/10 bg-surface/60">
        <div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-4 px-6 py-8 sm:px-8">
          <div>
            <p className="eyebrow">Docket directory · {orgName}</p>
            <h1 className="heading-serif mt-2 text-[30px] leading-tight sm:text-[34px]">
              Matters
            </h1>
            <p className="mt-1.5 text-[14px] text-ink-600">
              {cases.length}{" "}
              {cases.length === 1 ? "matter" : "matters"} across your
              organization. Click any file to pick up at its active stage.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {cases.length === 0 && (
              <ExampleCaseButton
                label="Load example matter"
                variant="outline"
                className="h-9 rounded-md border-navy-950/20 bg-paper text-[13px] font-semibold text-navy-950 hover:bg-tint"
                icon={<Sparkles className="h-3.5 w-3.5" />}
              />
            )}
            <Button
              asChild
              className="h-9 rounded-md bg-navy-950 px-4 text-[13px] font-semibold text-white hover:bg-navy-900"
            >
              <Link href="/dashboard/cases/new">
                <Plus className="h-4 w-4" />
                New matter
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-6 px-6 py-8 sm:px-8">
        {loadError && (
          <div
            role="alert"
            className="border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
          >
            {loadError}
          </div>
        )}

        {cases.length > 0 && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-400" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search title, court, or jurisdiction"
                aria-label="Search matters"
                className="h-9 border-navy-950/15 bg-white pl-9 text-[13px]"
              />
            </div>

            <div
              role="group"
              aria-label="Filter matters by stage"
              className="flex flex-wrap gap-1.5"
            >
              {STATUS_FILTERS.map((status) => {
                const active = statusFilter === status;
                return (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusFilter(status)}
                    className={cn(
                      "rounded-md border px-2.5 py-1 font-mono text-[11px] transition-colors",
                      active
                        ? "border-navy-950 bg-navy-950 text-white"
                        : "border-navy-950/12 bg-white text-ink-600 hover:bg-tint hover:text-navy-950",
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
          <div className="border border-navy-950/12 bg-white px-6 py-16 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center border border-navy-950/12 bg-tint text-navy-950">
              <FolderOpen className="h-6 w-6" />
            </div>
            <h2 className="font-serif text-xl font-semibold text-navy-950">
              No matters on the docket yet
            </h2>
            <p className="mx-auto mt-2 max-w-md text-[14px] text-ink-600">
              Start a new matter from a client narrative, or load the pre-built
              Smith v. Acme Corp. federal file to walk through all five stages.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Button
                asChild
                className="h-10 rounded-md bg-navy-950 px-5 text-[13px] font-semibold text-white hover:bg-navy-900"
              >
                <Link href="/dashboard/cases/new">
                  <Plus className="h-4 w-4" />
                  Create your first matter
                </Link>
              </Button>
              <ExampleCaseButton
                label="Load Smith v. Acme (Example)"
                variant="outline"
                className="h-10 rounded-md border-navy-950/20 bg-paper px-4 text-[13px] font-semibold text-navy-950 hover:bg-tint"
                icon={<Sparkles className="h-3.5 w-3.5" />}
              />
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="border border-navy-950/12 bg-white px-6 py-12 text-center">
            <p className="font-serif text-lg font-semibold text-navy-950">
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
              className="mt-4"
              onClick={() => {
                setQuery("");
                setStatusFilter("ALL");
              }}
            >
              Reset filters
            </Button>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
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
