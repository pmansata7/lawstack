import { prisma } from "@/lib/prisma";
import {
  canAccessAllOrgCases,
  caseByIdWhere,
  caseListWhere,
  type CaseAccessSession,
} from "@/lib/cases/case-access-policy";

export {
  canAccessAllOrgCases,
  caseByIdWhere,
  caseListWhere,
  type CaseAccessSession,
};

export function canGrantCaseAccess(session: CaseAccessSession): boolean {
  return canAccessAllOrgCases(session);
}

/** Whether this user may add or remove teammates on a matter. */
export async function canManageCaseCollaborators(
  session: CaseAccessSession,
  caseId: string,
): Promise<boolean> {
  if (canAccessAllOrgCases(session)) return true;
  const row = await prisma.collaboration.findUnique({
    where: {
      caseId_userId: { caseId, userId: session.id },
    },
    select: { permission: true },
  });
  return Boolean(row && row.permission !== "view");
}

export async function grantCaseCollaborator(params: {
  caseId: string;
  userId: string;
  email: string;
  permission?: string;
}) {
  return prisma.collaboration.upsert({
    where: {
      caseId_userId: { caseId: params.caseId, userId: params.userId },
    },
    create: {
      caseId: params.caseId,
      userId: params.userId,
      email: params.email,
      permission: params.permission ?? "edit",
    },
    update: {
      email: params.email,
    },
  });
}