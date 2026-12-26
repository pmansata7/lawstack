"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  ArrowRight,
  FileText,
  FolderOpen,
  Gavel,
  CheckCircle2,
  ShieldCheck,
  TrendingUp,
  Users,
} from "lucide-react";

export function Hero() {
  return (
    <section className="relative overflow-hidden bg-paper">
      {/* Subtle warm ambient atmosphere — zero lines or grids */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-[460px] max-w-5xl rounded-full bg-[radial-gradient(ellipse_at_center,rgba(0,88,232,0.055),rgba(19,42,86,0.025)_45%,transparent_72%)] blur-2xl"
      />

      <div className="container-x relative grid grid-cols-1 items-center gap-10 pt-10 pb-14 sm:gap-14 sm:pt-14 sm:pb-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.06fr)] lg:gap-16 lg:pt-20 lg:pb-28">
        <div className="min-w-0 max-w-xl">
          <p className="section-kicker">Litigation workspace</p>
          <h1 className="heading-display mt-3.5 text-balance text-[34px] leading-[1.08] sm:mt-4 sm:text-[52px] sm:leading-[1.06] lg:text-[58px]">
            Facts first.
            <br />
            Filings that hold up.
          </h1>
          <p className="mt-4 text-pretty text-[15.5px] leading-[1.65] text-ink-600 sm:mt-6 sm:text-[17px] sm:leading-[1.68]">
            Lawstack connects evidence, legal elements, and draft pleadings in
            one calm workspace—so your complaint reads like the record, not a
            template.
          </p>

          <div className="mt-7 flex flex-col gap-3 sm:mt-9 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3.5">
            <Button
              className="h-12 w-full rounded-full bg-navy-950 px-7 text-[14px] font-semibold text-white shadow-soft hover:bg-navy-900 sm:w-auto"
              asChild
            >
              <Link href="/signup">
                Request access
                <ArrowRight className="ml-1.5 h-4 w-4" />
              </Link>
            </Button>
            <Button
              variant="outline"
              className="h-12 w-full rounded-full border-navy-950/12 bg-white px-7 text-[14px] font-semibold text-navy-950 shadow-2xs hover:bg-surface sm:w-auto"
              asChild
            >
              <Link href="/login">Sign in</Link>
            </Button>
          </div>

          <dl className="mt-8 grid grid-cols-1 gap-2.5 sm:mt-10 sm:grid-cols-3 sm:gap-4">
            {[
              { term: "Setup", detail: "Jurisdiction & claims" },
              { term: "Record", detail: "Facts linked to proof" },
              { term: "Draft", detail: "Court-ready output" },
            ].map((item) => (
              <div key={item.term} className="min-w-0 rounded-2xl bg-surface/85 px-4 py-3 sm:py-3.5">
                <dt className="text-[11px] font-semibold tracking-wide text-ink-500">
                  {item.term}
                </dt>
                <dd className="mt-1 text-[13px] font-semibold leading-snug text-navy-950">
                  {item.detail}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="relative min-w-0">
          <div className="surface-card-lg overflow-hidden p-2 sm:p-2.5">
            <div className="flex min-h-[370px] flex-col overflow-hidden rounded-[1.25rem] bg-paper sm:flex-row">
              {/* Mobile header */}
              <div className="flex items-center justify-between gap-2 bg-navy-950 px-4 py-3 text-white sm:hidden">
                <span className="shrink-0 text-[11px] font-medium text-white/75">
                  Case file
                </span>
                <span className="min-w-0 truncate font-heading text-sm font-semibold">
                  Smith v. Acme Corp.
                </span>
              </div>

              {/* Desktop navy rail */}
              <aside className="hidden w-[166px] shrink-0 flex-col bg-navy-950 p-4 text-white sm:flex">
                <div className="flex items-center gap-2 text-white/75">
                  <FileText className="h-3.5 w-3.5" />
                  <span className="text-[11px] font-medium">Complaint</span>
                </div>
                <p className="mt-3 font-heading text-[14px] font-semibold leading-snug">
                  Smith v. Acme Corp.
                </p>
                <span className="mt-2.5 inline-flex w-fit rounded-full bg-white/12 px-2.5 py-0.5 text-[10px] font-medium text-white/90">
                  Federal
                </span>

                <nav className="mt-6 space-y-1">
                  {[
                    { label: "Facts", active: true },
                    { label: "Evidence", active: false },
                    { label: "Analysis", active: false },
                    { label: "Draft", active: false },
                  ].map((tab) => (
                    <div
                      key={tab.label}
                      className={
                        tab.active
                          ? "rounded-xl bg-white/14 px-3 py-2 text-[12px] font-semibold text-white"
                          : "rounded-xl px-3 py-2 text-[12px] font-medium text-white/60"
                      }
                    >
                      {tab.label}
                    </div>
                  ))}
                </nav>
              </aside>

              {/* Soft floating preview interior */}
              <div className="min-w-0 flex-1 bg-white p-4 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-heading text-[13px] font-semibold text-navy-950">
                    Case record
                  </p>
                  <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-semibold text-brand-600">
                    Ready to draft
                  </span>
                </div>

                <div className="mt-3.5 space-y-1.5">
                  <FactRow
                    icon={<FolderOpen className="h-3.5 w-3.5" />}
                    label="Incident timeline"
                    meta="12 events"
                  />
                  <FactRow
                    icon={<FileText className="h-3.5 w-3.5" />}
                    label="Exhibits & documents"
                    meta="8 files"
                  />
                  <FactRow
                    icon={<Users className="h-3.5 w-3.5" />}
                    label="Witnesses"
                    meta="3 logged"
                  />
                  <FactRow
                    icon={<TrendingUp className="h-3.5 w-3.5" />}
                    label="Damages schedule"
                    meta="Complete"
                  />
                  <FactRow
                    icon={<Gavel className="h-3.5 w-3.5" />}
                    label="Legal elements"
                    meta="Verified"
                  />
                </div>

                <div className="mt-4 rounded-2xl bg-surface p-3.5">
                  <p className="text-[11px] font-semibold text-ink-600">
                    Pre-filing check
                  </p>
                  <div className="mt-2 space-y-1.5">
                    <InsightRow
                      icon={<CheckCircle2 className="h-3.5 w-3.5 text-success-500" />}
                      text="All negligence elements supported by record"
                    />
                    <InsightRow
                      icon={<CheckCircle2 className="h-3.5 w-3.5 text-success-500" />}
                      text="Three on-point authorities linked"
                    />
                    <InsightRow
                      icon={<ShieldCheck className="h-3.5 w-3.5 text-gold-400" />}
                      text="Rule 12(b)(6) dismissal risk: low"
                    />
                  </div>
                </div>

                <Button
                  className="mt-4 h-10 w-full rounded-xl bg-navy-950 text-[13px] font-semibold text-white hover:bg-navy-900"
                  asChild
                >
                  <Link href="/signup">Generate draft</Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function FactRow({
  icon,
  label,
  meta,
}: {
  icon: React.ReactNode;
  label: string;
  meta: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-xl bg-paper px-3 py-2.5 sm:px-3.5">
      <div className="flex min-w-0 items-center gap-2 text-[12px] font-medium text-navy-950 sm:gap-2.5">
        <span className="shrink-0 text-ink-500">{icon}</span>
        <span className="truncate">{label}</span>
      </div>
      <span className="shrink-0 text-[11px] font-medium tabular-nums text-ink-500">
        {meta}
      </span>
    </div>
  );
}

function InsightRow({
  icon,
  text,
}: {
  icon: React.ReactNode;
  text: string;
}) {
  return (
    <div className="flex items-center gap-2 text-[11.5px] font-medium leading-snug text-navy-950">
      <span className="shrink-0">{icon}</span>
      <span>{text}</span>
    </div>
  );
}
