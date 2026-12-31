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
  deferCaseSummary?: boolean;
  inDrawer?: boolean;
  className?: string;
};

export async function WorkspaceSidebarLoader({
  session,
  deferCaseSummary = false,
  inDrawer,
  className,
}: WorkspaceSidebarLoaderProps) {
  let caseCount = 0;
  let latestCase: WorkspaceSidebarContext["latestCase"] = null;

  if (!deferCaseSummary) {
    const sidebarContext: WorkspaceSidebarContext =
      await getWorkspaceSidebarContext(session);
    caseCount = sidebarContext.caseCount;
    latestCase = sidebarContext.latestCase;
  }

  return (
    <DashboardSidebar
      orgName={session.orgName}
      orgType={session.orgType}
      email={session.email}
      role={session.role}
      isSuperAdmin={session.isSuperAdmin}
      orgId={session.orgId}
      caseCount={caseCount}
      latestCase={latestCase}
      deferCaseSummary={deferCaseSummary}
      inDrawer={inDrawer}
      className={className}
    />
  );
}