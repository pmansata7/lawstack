import { cache } from "react";
import { prisma } from "@/lib/prisma";
import {
  caseByIdWhere,
  type CaseAccessSession,
} from "@/lib/cases/case-access";

export const loadCaseTasksForSession = cache(
  async (session: CaseAccessSession, caseId: string) => {
    return prisma.caseTask.findMany({
      where: { case: caseByIdWhere(session, caseId) },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      select: {
        id: true,
        title: true,
        assigneeEmail: true,
        claimElement: true,
        status: true,
      },
    });
  },
);

export const loadCaseTeamForSession = cache(
  async (session: CaseAccessSession, caseId: string) => {
    const matter = await prisma.case.findFirst({
      where: caseByIdWhere(session, caseId),
      select: { id: true },
    });
    if (!matter) return null;

    const [collaborators, memberCount] = await Promise.all([
      prisma.collaboration.findMany({
        where: { caseId },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          userId: true,
          email: true,
          permission: true,
        },
      }),
      prisma.orgMember.count({ where: { organizationId: session.orgId } }),
    ]);

    return { collaborators, members: [], memberCount };
  },
);