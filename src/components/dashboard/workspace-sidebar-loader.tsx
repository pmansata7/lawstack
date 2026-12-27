import {
  getWorkspaceSidebarContext,
  type WorkspaceSidebarContext,
} from "@/lib/workspace/get-workspace-context";
import type { CaseAccessSession } from "@/lib/cases/case-access";
import { DashboardSidebar } from "@/components/dashboard/sidebar";

type WorkspaceSidebarLoaderProps = {
  session: CaseAccessSession & {
    email: string;
    orgName: string;
    orgType: string;
    role: string;
    isSuperAdmin: boolean;
  };
  inDrawer?: boolean;
  className?: string;
};

export async function WorkspaceSidebarLoader({
  session,
  inDrawer,
  className,
}: WorkspaceSidebarLoaderProps) {
  const sidebarContext: WorkspaceSidebarContext =
    await getWorkspaceSidebarContext(session);

  return (
    <DashboardSidebar
      orgName={session.orgName}
      orgType={session.orgType}
      email={session.email}
      role={session.role}
      isSuperAdmin={session.isSuperAdmin}
      caseCount={sidebarContext.caseCount}
      latestCase={sidebarContext.latestCase}
      aiReady={sidebarContext.aiReady}
      inDrawer={inDrawer}
      className={className}
    />
  );
}