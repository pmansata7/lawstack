import { readCachedDashboardHome } from "./dashboard-home-cache";
import { readCachedMattersDirectory } from "./matters-directory-cache";
import { pickPrimaryCase, type WorkspaceCaseSummary } from "./product-guide";
import type { WorkspaceSidebarCaseHints } from "./dashboard-home-cache";

function hintsFromCases(
  cases: WorkspaceCaseSummary[],
  totalCaseCount: number,
): WorkspaceSidebarCaseHints {
  const primary = pickPrimaryCase(cases);
  return {
    caseCount: totalCaseCount,
    latestCase: primary
      ? { id: primary.id, title: primary.title, status: primary.status }
      : null,
  };
}

export function readDashboardHomeSidebarHints(
  orgId: string,
): WorkspaceSidebarCaseHints | null {
  const payload = readCachedDashboardHome(orgId);
  if (!payload || payload.loadError) return null;
  return hintsFromCases(payload.cases, payload.totalCaseCount);
}

export function readMattersDirectorySidebarHints(
  orgName: string,
): WorkspaceSidebarCaseHints | null {
  const payload = readCachedMattersDirectory(orgName);
  if (!payload || payload.loadError) return null;
  return hintsFromCases(payload.cases, payload.totalCaseCount);
}