"use client";

import Link from "next/link";
import {
  CheckCircle2,
  Cpu,
  FileText,
  FolderOpen,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { SUPER_ADMIN_PATH } from "@/lib/auth/super-admin";
import type { WorkspaceOrgMetrics } from "@/lib/workspace/org-metrics";
import {
  formatOrgTypeLabel,
  formatRoleLabel,
} from "@/lib/workspace/product-guide";
import {
  useWorkspaceAiSummary,
  useWorkspaceOrgMetrics,
} from "@/components/dashboard/use-workspace-org-metrics";

type WorkspaceMetricsStripProps = {
  orgId: string;
  hasCases: boolean;
  orgType: string;
  role: string;
  isSuperAdmin: boolean;
  initialMetrics: WorkspaceOrgMetrics;
};

export function WorkspaceMetricsStrip({
  orgId,
  hasCases,
  orgType,
  role,
  isSuperAdmin,
  initialMetrics,
}: WorkspaceMetricsStripProps) {
  const metrics = useWorkspaceOrgMetrics(orgId, initialMetrics);
  const { aiReady, aiProviderLabel, loaded: aiLoaded } =
    useWorkspaceAiSummary(orgId);
  const aiLabel = !aiLoaded
    ? "…"
    : isSuperAdmin
      ? aiProviderLabel || "Not configured"
      : aiReady
        ? "Ready"
        : "Unavailable";

  return (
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
              {aiLabel}
            </Link>
          ) : (
            <span className={aiReady ? "text-success-500" : "text-ink-500"}>
              {aiLabel}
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
  );
}