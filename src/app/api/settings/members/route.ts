import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth/session-from-request";
import {
  canInviteOrgMembers,
  canManageOrgMembers,
  isOrgAdminRole,
  resolveAccessTier,
} from "@/lib/auth/roles";
import { isSuperAdminEmail } from "@/lib/auth/super-admin";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const members = await prisma.orgMember.findMany({
      where: { organizationId: session.orgId },
      orderBy: [{ createdAt: "asc" }],
      select: {
        id: true,
        userId: true,
        email: true,
        role: true,
        createdAt: true,
      },
    });

    const orgAdminCount = members.filter((m) => isOrgAdminRole(m.role)).length;

    return NextResponse.json({
      members: members.map((m) => {
        const superAdmin = isSuperAdminEmail(m.email);
        return {
          id: m.id,
          userId: m.userId,
          email: m.email,
          role: m.role,
          accessTier: resolveAccessTier({
            email: m.email,
            role: m.role,
            isSuperAdmin: superAdmin,
          }),
          isSuperAdmin: superAdmin,
          isCurrentUser: m.userId === session.id,
          createdAt: m.createdAt.toISOString(),
        };
      }),
      orgAdminCount,
      canManageMembers: canManageOrgMembers(session),
      canInviteMembers: canInviteOrgMembers(session),
      currentUserAccessTier: session.accessTier,
      currentUserRole: session.role,
    });
  } catch (error) {
    console.error("GET /api/settings/members error:", error);
    return NextResponse.json(
      { error: "Failed to load organization members." },
      { status: 500 },
    );
  }
}
