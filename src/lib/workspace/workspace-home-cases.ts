import { cache } from "react";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  caseListWhere,
  type CaseAccessSession,
} from "@/lib/cases/case-access";
import {
  DASHBOARD_HOME_CASES_LIMIT,
  MATTERS_DIRECTORY_CASES_LIMIT,
} from "@/lib/cases/case-list-limits";
import type { WorkspaceCaseSummary } from "@/lib/workspace/product-guide";
import { formatCaseCaptionTitle } from "@/lib/legal/case-caption";

/** Shared include for workspace home + sidebar (deduped per request via `cache`). */
export const workspaceHomeCaseInclude = {
  _count: {
    select: {
      facts: true,
      evidence: true,
      drafts: true,
      analyses: true,
    },
  },
} satisfies Prisma.CaseInclude;

export const workspaceHomeCaseSelect = {
  id: true,
  title: true,
  plaintiff: true,
  defendant: true,
  opposingParty: true,
  status: true,
  courtType: true,
  jurisdiction: true,
  updatedAt: true,
  ...workspaceHomeCaseInclude,
} satisfies Prisma.CaseSelect;

export type WorkspaceHomeCaseRow = Prisma.CaseGetPayload<{
  select: typeof workspaceHomeCaseSelect;
}>;

export function serializeWorkspaceHomeCaseRow(
  item: WorkspaceHomeCaseRow,
): WorkspaceCaseSummary {
  return {
    id: item.id,
    title: formatCaseCaptionTitle(item),
    status: item.status,
    courtType: item.courtType,
    jurisdiction: item.jurisdiction,
    updatedAt: item.updatedAt.toISOString(),
    counts: {
      facts: item._count.facts,
      evidence: item._count.evidence,
      analyses: item._count.analyses,
      drafts: item._count.drafts,
    },
  };
}

/** Recent matters for `/dashboard` and sidebar "resume" (max `DASHBOARD_HOME_CASES_LIMIT`). */
export const getWorkspaceHomeCaseRows = cache(
  async function getWorkspaceHomeCaseRows(
    session: CaseAccessSession,
  ): Promise<WorkspaceHomeCaseRow[]> {
    return prisma.case.findMany({
      where: caseListWhere(session),
      orderBy: { updatedAt: "desc" },
      take: DASHBOARD_HOME_CASES_LIMIT,
      select: workspaceHomeCaseSelect,
    });
  },
);

const WORKSPACE_SIDEBAR_RECENT_TAKE = 3;

export type WorkspaceSidebarRecentCase = {
  id: string;
  title: string;
  status: string;
};

function mapSidebarRecentCase(row: {
  id: string;
  title: string;
  plaintiff: string | null;
  defendant: string | null;
  opposingParty: string | null;
  status: string;
}): WorkspaceSidebarRecentCase {
  return {
    id: row.id,
    title: formatCaseCaptionTitle(row),
    status: row.status,
  };
}

/** Lightweight recent rows for sidebar off `/dashboard` (layout-only routes). */
export const getWorkspaceSidebarRecentCases = cache(
  async function getWorkspaceSidebarRecentCases(
    session: CaseAccessSession,
  ): Promise<WorkspaceSidebarRecentCase[]> {
    const rows = await prisma.case.findMany({
      where: caseListWhere(session),
      orderBy: { updatedAt: "desc" },
      take: WORKSPACE_SIDEBAR_RECENT_TAKE,
      select: {
        id: true,
        title: true,
        plaintiff: true,
        defendant: true,
        opposingParty: true,
        status: true,
      },
    });
    return rows.map(mapSidebarRecentCase);
  },
);

export function isWorkspaceDashboardHomePath(pathname: string): boolean {
  const path = pathname.split("?")[0] ?? "";
  return path === "/dashboard" || path === "/dashboard/";
}

export type WorkspaceMattersDirectoryCaseRow = WorkspaceHomeCaseRow;

/** Matter list for `GET /api/workspace/matters` (up to `MATTERS_DIRECTORY_CASES_LIMIT`). */
export const getWorkspaceMattersDirectoryRows = cache(
  async function getWorkspaceMattersDirectoryRows(
    session: CaseAccessSession,
  ): Promise<WorkspaceMattersDirectoryCaseRow[]> {
    return prisma.case.findMany({
      where: caseListWhere(session),
      orderBy: { updatedAt: "desc" },
      take: MATTERS_DIRECTORY_CASES_LIMIT,
      select: workspaceHomeCaseSelect,
    });
  },
);

export function isWorkspaceMattersDirectoryPath(pathname: string): boolean {
  const path = pathname.split("?")[0] ?? "";
  return path === "/dashboard/cases" || path === "/dashboard/cases/";
}