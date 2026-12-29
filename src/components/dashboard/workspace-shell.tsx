"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, Plus } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { WorkspaceNavigationProgress } from "@/components/dashboard/workspace-navigation-progress";

type WorkspaceShellProps = {
  desktopSidebar: ReactNode;
  drawerSidebar: ReactNode;
  children: ReactNode;
};

function WorkspaceMobileDrawer({ drawerSidebar }: { drawerSidebar: ReactNode }) {
  const pathname = usePathname();
  const [openedAtPath, setOpenedAtPath] = useState<string | null>(null);
  const open = openedAtPath === pathname;

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => setOpenedAtPath(next ? pathname : null)}
    >
      <SheetTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            aria-label="Open workspace navigation"
            className="shrink-0 text-navy-950 hover:bg-tint"
          />
        }
      >
        <Menu className="h-5 w-5" />
      </SheetTrigger>
      <SheetContent
        side="left"
        showCloseButton
        className="h-dvh w-[19.5rem] max-w-[88vw] border-0 bg-navy-950 p-0 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] sm:max-w-[19.5rem]"
      >
        <SheetTitle className="sr-only">Workspace navigation</SheetTitle>
        <div className="h-full w-full [&_aside]:w-full [&_aside]:border-0">
          {drawerSidebar}
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function WorkspaceShell({
  desktopSidebar,
  drawerSidebar,
  children,
}: WorkspaceShellProps) {
  return (
    <div className="flex h-dvh flex-col overflow-x-clip bg-paper lg:flex-row">
      <WorkspaceNavigationProgress />

      {/* Mobile / tablet header with left-rail drawer trigger */}
      <header className="flex min-h-14 shrink-0 items-center justify-between gap-2 border-b border-navy-950/[0.06] bg-surface px-3 pt-[env(safe-area-inset-top)] sm:px-4 lg:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <WorkspaceMobileDrawer drawerSidebar={drawerSidebar} />
          <Logo href="/dashboard" className="min-w-0" />
        </div>

        <Button
          size="sm"
          asChild
          className="h-9 shrink-0 rounded-full bg-navy-950 px-3.5 text-[12.5px] font-semibold text-white hover:bg-navy-900"
        >
          <Link href="/dashboard/cases/new">
            <Plus className="h-3.5 w-3.5" />
            New matter
          </Link>
        </Button>
      </header>

      {/* Persistent desktop left rail */}
      <div className="hidden h-dvh shrink-0 lg:flex">{desktopSidebar}</div>

      {/* Main workspace viewport */}
      <main className="min-h-0 min-w-0 flex-1 overflow-x-clip overflow-y-auto bg-paper">
        {children}
      </main>
    </div>
  );
}