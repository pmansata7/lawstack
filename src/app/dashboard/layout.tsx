import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { getWorkspaceSidebarContext } from "@/lib/workspace/get-workspace-context";
import { WorkspaceShell } from "@/components/dashboard/workspace-shell";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  const sidebarContext = await getWorkspaceSidebarContext(session.orgId);

  return (
    <WorkspaceShell
      orgName={session.orgName}
      orgType={session.orgType}
      email={session.email}
      role={session.role}
      isSuperAdmin={session.isSuperAdmin}
      caseCount={sidebarContext.caseCount}
      latestCase={sidebarContext.latestCase}
      aiReady={sidebarContext.aiReady}
    >
      {children}
    </WorkspaceShell>
  );
}
