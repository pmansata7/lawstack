import type { Prisma } from "@prisma/client";
import { hiddenClientIntakeUploadMatterCaseWhere } from "../client-intake/intake-upload-matter-policy.ts";
import { isOrgAdminRole } from "../auth/roles.ts";
import type { SessionUser } from "../auth/session.ts";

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
  const base: Prisma.CaseWhereInput = {
    organizationId: session.orgId,
    ...hiddenClientIntakeUploadMatterCaseWhere(),
  };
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