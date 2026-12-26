import type { NextRequest } from "next/server";
import { getRequestUser } from "@/lib/auth/get-request-user";
import { provisionOrganizationForUser } from "@/lib/auth/provision-organization";
import { isOrgAdminRole, resolveAccessTier } from "@/lib/auth/roles";
import type { SessionUser } from "@/lib/auth/session";
import { isSuperAdminEmail } from "@/lib/auth/super-admin";
import { prisma } from "@/lib/prisma";

async function memberToSession(
  userId: string,
  email: string,
): Promise<SessionUser | null> {
  const member = await prisma.orgMember.findFirst({
    where: { userId },
    include: { organization: true },
  });

  if (!member) return null;

  const isSuperAdmin = isSuperAdminEmail(email);
  const accessTier = resolveAccessTier({
    email,
    role: member.role,
    isSuperAdmin,
  });

  return {
    id: userId,
    email,
    orgId: member.organizationId,
    orgName: member.organization.name,
    orgType: member.organization.type,
    role: member.role,
    isSuperAdmin,
    isOrgAdmin: isSuperAdmin || isOrgAdminRole(member.role),
    accessTier,
  };
}

export async function getSessionFromRequest(
  req: NextRequest,
): Promise<SessionUser | null> {
  const user = await getRequestUser(req);
  if (!user?.email) return null;

  const session = await memberToSession(user.id, user.email);
  if (session) return session;

  const inviteToken = user.user_metadata?.invite_token as string | undefined;
  const orgName = user.user_metadata?.org_name as string | undefined;
  if (!orgName && !inviteToken) return null;

  try {
    await provisionOrganizationForUser({
      userId: user.id,
      email: user.email,
      orgName: orgName ?? "",
      orgType: user.user_metadata?.org_type as string | undefined,
      fullName: user.user_metadata?.full_name as string | undefined,
      inviteToken,
    });
  } catch (error) {
    console.error("getSessionFromRequest org provision error:", error);
    return null;
  }

  return memberToSession(user.id, user.email);
}
