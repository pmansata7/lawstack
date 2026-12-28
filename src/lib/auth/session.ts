import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isSuperAdminEmail } from "@/lib/auth/super-admin";
import {
  isOrgAdminRole,
  resolveAccessTier,
  type AccessTier,
} from "@/lib/auth/roles";
import { prisma } from "@/lib/prisma";

export interface SessionUser {
  id: string;
  email: string;
  orgId: string;
  orgName: string;
  orgType: string;
  role: string;
  isSuperAdmin: boolean;
  isOrgAdmin: boolean;
  accessTier: AccessTier;
}

export const getSession = cache(async function getSession(): Promise<SessionUser | null> {
  if (!isSupabaseConfigured()) {
    return null;
  }

  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError) {
      console.error("getSession auth error:", authError);
      return null;
    }

    if (!user) return null;

    const member = await prisma.orgMember.findFirst({
      where: { userId: user.id },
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

    const email = user.email ?? member.email;
    const isSuperAdmin = isSuperAdminEmail(user.email);
    const accessTier = resolveAccessTier({
      email,
      role: member.role,
      isSuperAdmin,
    });

    return {
      id: user.id,
      email,
      orgId: member.organizationId,
      orgName: member.organization.name,
      orgType: member.organization.type,
      role: member.role,
      isSuperAdmin,
      isOrgAdmin: isSuperAdmin || isOrgAdminRole(member.role),
      accessTier,
    };
  } catch (error) {
    console.error("getSession error:", error);
    return null;
  }
});

export async function requireSession(): Promise<SessionUser> {
  const session = await getSession();
  if (!session) {
    throw new Error("Unauthorized");
  }
  return session;
}
