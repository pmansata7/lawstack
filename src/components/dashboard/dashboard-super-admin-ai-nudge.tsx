"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { SUPER_ADMIN_PATH } from "@/lib/auth/super-admin";
import { useWorkspaceAiSummary } from "@/components/dashboard/use-workspace-org-metrics";

export function DashboardSuperAdminAiNudge({
  orgId,
  hasCases,
}: {
  orgId: string;
  hasCases: boolean;
}) {
  const { aiReady, loaded } = useWorkspaceAiSummary(orgId);
  if (!loaded || aiReady) return null;

  return (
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
  );
}