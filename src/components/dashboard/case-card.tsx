"use client";

import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DeleteCaseDialog } from "@/components/cases/delete-case-dialog";
import { FileText, FolderOpen, Brain, PenLine, ArrowUpRight } from "lucide-react";
import {
  formatCaseStatusLabel,
  formatCourtTypeLabel,
  getCaseResumeHref,
  isExampleMatterTitle,
} from "@/lib/workspace/product-guide";

export type DashboardCaseCardProps = {
  id: string;
  title: string;
  status: string;
  courtType: string;
  jurisdiction: string;
  counts: {
    facts: number;
    evidence: number;
    analyses: number;
    drafts: number;
  };
};

export function DashboardCaseCard({
  id,
  title,
  status,
  courtType,
  jurisdiction,
  counts,
}: DashboardCaseCardProps) {
  const resumeHref = getCaseResumeHref(id, status);
  const courtLabel = formatCourtTypeLabel(courtType);
  const statusLabel = formatCaseStatusLabel(status);
  const isSample = isExampleMatterTitle(title);

  return (
    <Card className="surface-card-interactive min-w-0 gap-0 border-0 py-0">
      <CardHeader className="p-4 pb-3 sm:p-5 sm:pb-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="mb-2 flex flex-wrap items-center gap-1.5 sm:mb-2.5">
              <Badge
                variant="secondary"
                className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-semibold text-brand-600"
              >
                {statusLabel}
              </Badge>
              {isSample && (
                <Badge
                  variant="outline"
                  className="rounded-full border-amber-500/30 bg-amber-50 px-2 py-0.5 text-[10.5px] font-semibold text-amber-800"
                >
                  Sample · Safe to delete
                </Badge>
              )}
            </div>
            <Link href={resumeHref} className="group block min-w-0">
              <CardTitle className="flex items-start justify-between gap-1.5 font-heading text-[16.5px] font-semibold leading-snug tracking-[-0.02em] text-navy-950 group-hover:text-brand-600 sm:text-[17px]">
                <span className="line-clamp-2 break-words">{title}</span>
                <ArrowUpRight className="mt-0.5 h-4 w-4 shrink-0 text-ink-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand-600" />
              </CardTitle>
            </Link>
          </div>
          <div onClick={(e) => e.preventDefault()} className="shrink-0">
            <DeleteCaseDialog
              caseId={id}
              caseTitle={title}
              redirectTo={null}
              variant="icon"
            />
          </div>
        </div>
        <CardDescription className="truncate pt-1 text-[12.5px] text-ink-500">
          <Link href={resumeHref} className="hover:text-navy-950">
            {courtLabel} · {jurisdiction}
          </Link>
        </CardDescription>
      </CardHeader>
      <CardContent className="px-4 pt-0 pb-4 sm:px-5 sm:pb-5">
        <Link
          href={resumeHref}
          className="grid grid-cols-2 gap-2 rounded-xl bg-surface/75 p-3 text-[12px] font-medium text-ink-600"
        >
          <span className="flex min-w-0 items-center gap-1.5 truncate tabular-nums">
            <FileText className="h-3.5 w-3.5 shrink-0 text-ink-400" />
            <span className="truncate">{counts.facts} {counts.facts === 1 ? "fact" : "facts"}</span>
          </span>
          <span className="flex min-w-0 items-center gap-1.5 truncate tabular-nums">
            <FolderOpen className="h-3.5 w-3.5 shrink-0 text-ink-400" />
            <span className="truncate">{counts.evidence} {counts.evidence === 1 ? "exhibit" : "exhibits"}</span>
          </span>
          <span className="flex min-w-0 items-center gap-1.5 truncate tabular-nums">
            <Brain className="h-3.5 w-3.5 shrink-0 text-ink-400" />
            <span className="truncate">{counts.analyses} {counts.analyses === 1 ? "analysis" : "analyses"}</span>
          </span>
          <span className="flex min-w-0 items-center gap-1.5 truncate tabular-nums">
            <PenLine className="h-3.5 w-3.5 shrink-0 text-ink-400" />
            <span className="truncate">{counts.drafts} {counts.drafts === 1 ? "draft" : "drafts"}</span>
          </span>
        </Link>
      </CardContent>
    </Card>
  );
}
