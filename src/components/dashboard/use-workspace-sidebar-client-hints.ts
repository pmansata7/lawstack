"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  subscribeDashboardHomeInvalidation,
  type WorkspaceSidebarCaseHints,
} from "@/lib/workspace/dashboard-home-cache";
import {
  isWorkspaceDashboardHomePath,
  isWorkspaceMattersDirectoryPath,
} from "@/lib/workspace/workspace-home-cases";
import { subscribeMattersDirectoryInvalidation } from "@/lib/workspace/matters-directory-cache";
import {
  readDashboardHomeSidebarHints,
  readMattersDirectorySidebarHints,
} from "@/lib/workspace/workspace-sidebar-hints";

function readHintsForPath(
  orgId: string,
  orgName: string,
  pathname: string,
): WorkspaceSidebarCaseHints | null {
  if (isWorkspaceDashboardHomePath(pathname)) {
    return readDashboardHomeSidebarHints(orgId);
  }
  if (isWorkspaceMattersDirectoryPath(pathname)) {
    return readMattersDirectorySidebarHints(orgName);
  }
  return null;
}

/** Sidebar matter count / resume when SSR skipped duplicate Prisma on deferred list routes. */
export function useWorkspaceSidebarClientHints(
  orgId: string,
  orgName: string,
  enabled: boolean,
): WorkspaceSidebarCaseHints | null {
  const pathname = usePathname() ?? "";
  const [hints, setHints] = useState<WorkspaceSidebarCaseHints | null>(() =>
    enabled ? readHintsForPath(orgId, orgName, pathname) : null,
  );

  useEffect(() => {
    if (!enabled) return;

    const refresh = () => {
      setHints(readHintsForPath(orgId, orgName, pathname));
    };
    refresh();

    const unsubHome = subscribeDashboardHomeInvalidation(({ orgId: target }) => {
      if (target && target !== orgId) return;
      if (isWorkspaceDashboardHomePath(pathname)) refresh();
    });
    const unsubMatters = subscribeMattersDirectoryInvalidation(() => {
      if (isWorkspaceMattersDirectoryPath(pathname)) refresh();
    });

    return () => {
      unsubHome();
      unsubMatters();
    };
  }, [enabled, orgId, orgName, pathname]);

  return enabled ? hints : null;
}