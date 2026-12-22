"use client";

import { useState } from "react";
import Link from "next/link";
import { Menu, Plus } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  DashboardSidebar,
  type DashboardSidebarProps,
} from "@/components/dashboard/sidebar";

type WorkspaceShellProps = Omit<
  DashboardSidebarProps,
  "onNavigate" | "className" | "inDrawer"
> & {
  children: React.ReactNode;
};

export function WorkspaceShell({
  children,
  ...sidebarProps
}: WorkspaceShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex h-screen flex-col bg-paper lg:flex-row">
      {/* Mobile / tablet header with left-rail drawer trigger */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-navy-950/10 bg-surface px-4 lg:hidden">
        <div className="flex items-center gap-2.5">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Open workspace navigation and product guide"
                  className="text-navy-950 hover:bg-tint"
                />
              }
            >
              <Menu className="h-5 w-5" />
            </SheetTrigger>
            <SheetContent
              side="left"
              showCloseButton
              className="w-[19.5rem] max-w-[90vw] border-r border-navy-950/12 bg-surface p-0 sm:max-w-[19.5rem]"
            >
              <SheetTitle className="sr-only">
                Workspace navigation and how Lawstack works
              </SheetTitle>
              <DashboardSidebar
                {...sidebarProps}
                inDrawer
                onNavigate={() => setMobileOpen(false)}
                className="w-full border-r-0"
              />
            </SheetContent>
          </Sheet>
          <Logo href="/dashboard" />
        </div>

        <Button
          size="sm"
          asChild
          className="h-8 rounded-md bg-navy-950 px-3 text-[12px] font-semibold text-white hover:bg-navy-900"
        >
          <Link href="/dashboard/cases/new">
            <Plus className="h-3.5 w-3.5" />
            New matter
          </Link>
        </Button>
      </header>

      {/* Persistent desktop left rail */}
      <div className="hidden h-screen shrink-0 lg:flex">
        <DashboardSidebar {...sidebarProps} />
      </div>

      {/* Main workspace viewport */}
      <main className="min-h-0 min-w-0 flex-1 overflow-y-auto bg-paper">
        {children}
      </main>
    </div>
  );
}
