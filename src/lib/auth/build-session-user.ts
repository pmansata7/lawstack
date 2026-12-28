import { isSuperAdminEmail } from "@/lib/auth/super-admin";
import {
  isOrgAdminRole,
  resolveAccessTier,
} from "@/lib/auth/roles";
import type { SessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";

/** Build a workspace session from Supabase user id + email (org member lookup). */
export async function buildSessionUserFromIds(
  userId: string,
  email: string,
): Promise<SessionUser | null> {
  const member = await prisma.orgMember.findFirst({
    where: { userId },
    select: {
      organizationId: true,
      email: true,
      role: true,
      organization: {
        select: { name: true, type: true },
      },
    },
  });

  if (!member) return null;

  const resolvedEmail = email || member.email;
  const isSuperAdmin = isSuperAdminEmail(resolvedEmail);
  const accessTier = resolveAccessTier({
    email: resolvedEmail,
    role: member.role,
    isSuperAdmin,
  });

  return {
    id: userId,
    email: resolvedEmail,
    orgId: member.organizationId,
    orgName: member.organization.name,
    orgType: member.organization.type,
    role: member.role,
    isSuperAdmin,
    isOrgAdmin: isSuperAdmin || isOrgAdminRole(member.role),
    accessTier,
  };
}