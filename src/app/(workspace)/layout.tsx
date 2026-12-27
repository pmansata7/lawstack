import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { SUPER_ADMIN_PATH } from "@/lib/auth/super-admin";
import { getWorkspaceSidebarContext } from "@/lib/workspace/get-workspace-context";
import { WorkspaceShell } from "@/components/dashboard/workspace-shell";

export const dynamic = "force-dynamic";

export default async function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) {
    const pathname = (await headers()).get("x-pathname") ?? "";
    if (pathname.startsWith(SUPER_ADMIN_PATH)) {
      redirect(`/login?redirect=${encodeURIComponent(pathname)}`);
    }
    redirect("/login");
  }

  const sidebarContext = await getWorkspaceSidebarContext(session);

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