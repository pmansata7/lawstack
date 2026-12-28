import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { canInviteOrgMembers } from "@/lib/auth/roles";
import { DashboardHomeView } from "@/components/dashboard/dashboard-home-view";

export const metadata: Metadata = {
  title: "Workspace — Lawstack",
  description:
    "Your Lawstack litigation workspace: organize facts, map claim elements, analyze dismissal risk, and draft court-ready pleadings.",
};

export default async function DashboardPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  return (
    <DashboardHomeView
      orgId={session.orgId}
      orgName={session.orgName}
      orgType={session.orgType}
      role={session.role}
      isSuperAdmin={session.isSuperAdmin}
      canInviteTeammates={canInviteOrgMembers(session)}
    />
  );
}