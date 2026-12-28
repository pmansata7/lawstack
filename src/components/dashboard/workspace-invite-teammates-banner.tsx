"use client";

import Link from "next/link";
import { UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useOrgMemberCount } from "@/components/dashboard/use-workspace-org-metrics";

export function WorkspaceInviteTeammatesBanner({
  orgId,
  canInviteTeammates,
}: {
  orgId: string;
  canInviteTeammates: boolean;
}) {
  const orgMemberCount = useOrgMemberCount(orgId);

  if (!canInviteTeammates || orgMemberCount === null || orgMemberCount > 1) {
    return null;
  }

  return (
    <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-brand-200/80 bg-brand-50/50 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-navy-950">
          Bring your team into Lawstack
        </p>
        <p className="mt-0.5 text-[13px] text-ink-600">
          Invite co-counsel or paralegals to share matters, assign tasks, and tag
          each other in draft review comments.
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
  );
}