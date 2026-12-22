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

  return (
    <Card className="rounded-none border border-navy-950/12 bg-white ring-0 transition-colors hover:bg-tint/45">
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <Badge
              variant="secondary"
              className="mb-2 rounded-sm bg-tint px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-navy-950"
            >
              {statusLabel}
            </Badge>
            <Link href={resumeHref} className="group block min-w-0">
              <CardTitle className="flex items-start justify-between gap-1.5 font-serif text-[18px] font-semibold leading-snug text-navy-950 group-hover:underline">
                <span className="line-clamp-2">{title}</span>
                <ArrowUpRight className="mt-1 h-3.5 w-3.5 shrink-0 text-ink-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-navy-950" />
              </CardTitle>
            </Link>
          </div>
          <div onClick={(e) => e.preventDefault()} className="shrink-0">
            <DeleteCaseDialog
              caseId={id}
              caseTitle={title}
              variant="icon"
            />
          </div>
        </div>
        <CardDescription className="pt-0.5 font-mono text-[11px] text-ink-500">
          <Link href={resumeHref} className="hover:text-navy-950">
            {courtLabel} · {jurisdiction}
          </Link>
        </CardDescription>
      </CardHeader>
      <CardContent className="border-t border-navy-950/8 pt-3">
        <Link
          href={resumeHref}
          className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[12px] text-ink-600"
        >
          <span className="flex items-center gap-1.5 tabular-nums">
            <FileText className="h-3.5 w-3.5 text-ink-400" />
            {counts.facts} {counts.facts === 1 ? "fact" : "facts"}
          </span>
          <span className="flex items-center gap-1.5 tabular-nums">
            <FolderOpen className="h-3.5 w-3.5 text-ink-400" />
            {counts.evidence} {counts.evidence === 1 ? "exhibit" : "exhibits"}
          </span>
          <span className="flex items-center gap-1.5 tabular-nums">
            <Brain className="h-3.5 w-3.5 text-ink-400" />
            {counts.analyses} {counts.analyses === 1 ? "analysis" : "analyses"}
          </span>
          <span className="flex items-center gap-1.5 tabular-nums">
            <PenLine className="h-3.5 w-3.5 text-ink-400" />
            {counts.drafts} {counts.drafts === 1 ? "draft" : "drafts"}
          </span>
        </Link>
      </CardContent>
    </Card>
  );
}
