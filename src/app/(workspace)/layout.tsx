import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { SUPER_ADMIN_PATH } from "@/lib/auth/super-admin";
import { WorkspaceShell } from "@/components/dashboard/workspace-shell";
import { DashboardSidebarSkeleton } from "@/components/dashboard/dashboard-sidebar-skeleton";
import { WorkspaceSidebarLoader } from "@/components/dashboard/workspace-sidebar-loader";
import {
  isWorkspaceDashboardHomePath,
  isWorkspaceMattersDirectoryPath,
} from "@/lib/workspace/workspace-home-cases";

export const dynamic = "force-dynamic";

export default async function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const requestHeaders = await headers();
  const pathname = requestHeaders.get("x-pathname") ?? "";

  const session = await getSession();
  if (!session) {
    if (pathname.startsWith(SUPER_ADMIN_PATH)) {
      redirect(`/login?redirect=${encodeURIComponent(pathname)}`);
    }
    redirect("/login");
  }

  const deferSidebarCaseSummary =
    isWorkspaceDashboardHomePath(pathname) ||
    isWorkspaceMattersDirectoryPath(pathname);

  const desktopSidebar = (
    <Suspense fallback={<DashboardSidebarSkeleton />}>
      <WorkspaceSidebarLoader
        session={session}
        deferCaseSummary={deferSidebarCaseSummary}
      />
    </Suspense>
  );

  const drawerSidebar = (
    <Suspense fallback={<DashboardSidebarSkeleton className="w-full border-0" />}>
      <WorkspaceSidebarLoader
        session={session}
        deferCaseSummary={deferSidebarCaseSummary}
        inDrawer
      />
    </Suspense>
  );

  return (
    <WorkspaceShell desktopSidebar={desktopSidebar} drawerSidebar={drawerSidebar}>
      {children}
    </WorkspaceShell>
  );
}