import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { isSuperAdminSession, SUPER_ADMIN_PATH } from "@/lib/auth/super-admin";
import { getWorkspaceSidebarContext } from "@/lib/workspace/get-workspace-context";
import { WorkspaceShell } from "@/components/dashboard/workspace-shell";
import { AdminSubNav } from "@/components/admin/admin-sub-nav";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) {
    redirect(`/login?redirect=${encodeURIComponent(SUPER_ADMIN_PATH)}`);
  }

  if (!isSuperAdminSession(session)) {
    redirect("/dashboard");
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
      <AdminSubNav />
      {children}
    </WorkspaceShell>
  );
}
