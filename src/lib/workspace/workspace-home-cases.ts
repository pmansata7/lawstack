import { cache } from "react";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  caseListWhere,
  type CaseAccessSession,
} from "@/lib/cases/case-access";
import { DASHBOARD_HOME_CASES_LIMIT } from "@/lib/cases/case-list-limits";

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

export type WorkspaceHomeCaseRow = Prisma.CaseGetPayload<{
  include: typeof workspaceHomeCaseInclude;
}>;

/** Recent matters for `/dashboard` and sidebar "resume" (max `DASHBOARD_HOME_CASES_LIMIT`). */
export const getWorkspaceHomeCaseRows = cache(
  async function getWorkspaceHomeCaseRows(
    session: CaseAccessSession,
  ): Promise<WorkspaceHomeCaseRow[]> {
    return prisma.case.findMany({
      where: caseListWhere(session),
      orderBy: { updatedAt: "desc" },
      take: DASHBOARD_HOME_CASES_LIMIT,
      include: workspaceHomeCaseInclude,
    });
  },
);