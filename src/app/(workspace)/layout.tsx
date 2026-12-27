import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { SUPER_ADMIN_PATH } from "@/lib/auth/super-admin";
import { WorkspaceShell } from "@/components/dashboard/workspace-shell";
import { DashboardSidebarSkeleton } from "@/components/dashboard/dashboard-sidebar-skeleton";
import { WorkspaceSidebarLoader } from "@/components/dashboard/workspace-sidebar-loader";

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

  const desktopSidebar = (
    <Suspense fallback={<DashboardSidebarSkeleton />}>
      <WorkspaceSidebarLoader session={session} />
    </Suspense>
  );

  const drawerSidebar = (
    <Suspense fallback={<DashboardSidebarSkeleton className="w-full border-0" />}>
      <WorkspaceSidebarLoader session={session} inDrawer />
    </Suspense>
  );

  return (
    <WorkspaceShell desktopSidebar={desktopSidebar} drawerSidebar={drawerSidebar}>
      {children}
    </WorkspaceShell>
  );
}