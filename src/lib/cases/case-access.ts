import type { Prisma } from "@prisma/client";
import { isOrgAdminRole } from "@/lib/auth/roles";
import type { SessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";

export type CaseAccessSession = Pick<
  SessionUser,
  "id" | "orgId" | "role" | "isOrgAdmin" | "isSuperAdmin" | "email"
>;

/** Org admins (and platform super admins) see every matter in the organization. */
export function canAccessAllOrgCases(session: CaseAccessSession): boolean {
  return (
    session.isSuperAdmin ||
    session.isOrgAdmin ||
    isOrgAdminRole(session.role)
  );
}

/** Prisma filter for matter lists (dashboard, sidebar, GET /api/cases). */
export function caseListWhere(
  session: CaseAccessSession,
): Prisma.CaseWhereInput {
  const base: Prisma.CaseWhereInput = { organizationId: session.orgId };
  if (canAccessAllOrgCases(session)) {
    return base;
  }
  return {
    ...base,
    collaborators: { some: { userId: session.id } },
  };
}

/** Prisma filter for a single matter id the current user may open. */
export function caseByIdWhere(
  session: CaseAccessSession,
  caseId: string,
): Prisma.CaseWhereInput {
  return {
    id: caseId,
    ...caseListWhere(session),
  };
}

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