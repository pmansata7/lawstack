import { NextRequest, NextResponse } from "next/server";
import { getRequestUser } from "@/lib/auth/get-request-user";
import { isSuperAdminEmail } from "@/lib/auth/super-admin";
import {
  canEditMemberRole,
  isOrgAdminRole,
  resolveAccessTier,
} from "@/lib/auth/roles";
import { invalidateSessionUserCache } from "@/lib/auth/build-session-user";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

async function requireSuperAdminUser(req: NextRequest) {
  const user = await getRequestUser(req);
  if (!user) {
    return {
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  if (!isSuperAdminEmail(user.email)) {
    return {
      error: NextResponse.json(
        { error: "Forbidden: super admin access required" },
        { status: 403 },
      ),
    };
  }
  return { user };
}

export async function GET(req: NextRequest) {
  const auth = await requireSuperAdminUser(req);
  if ("error" in auth) return auth.error;

  const organizations = await prisma.organization.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      type: true,
      createdAt: true,
      members: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          userId: true,
          email: true,
          role: true,
          createdAt: true,
        },
      },
      _count: {
        select: {
          cases: true,
          invitations: {
            where: { status: "PENDING" },
          },
        },
      },
    },
  });

  return NextResponse.json({
    organizations: organizations.map((org) => ({
      id: org.id,
      name: org.name,
      type: org.type,
      createdAt: org.createdAt.toISOString(),
      caseCount: org._count.cases,
      pendingInviteCount: org._count.invitations,
      orgAdminCount: org.members.filter((m) => isOrgAdminRole(m.role)).length,
      members: org.members.map((m) => {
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
          createdAt: m.createdAt.toISOString(),
        };
      }),
    })),
  });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireSuperAdminUser(req);
  if ("error" in auth) return auth.error;

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const memberId =
    typeof body.memberId === "string" ? body.memberId.trim() : "";
  const nextRoleRaw = typeof body.role === "string" ? body.role.trim() : "";

  if (!memberId || !nextRoleRaw) {
    return NextResponse.json(
      { error: "memberId and role are required." },
      { status: 400 },
    );
  }

  const target = await prisma.orgMember.findUnique({
    where: { id: memberId },
    select: {
      id: true,
      organizationId: true,
      userId: true,
      email: true,
      role: true,
      createdAt: true,
    },
  });

  if (!target) {
    return NextResponse.json(
      { error: "Organization member not found." },
      { status: 404 },
    );
  }

  const orgMembers = await prisma.orgMember.findMany({
    where: { organizationId: target.organizationId },
    select: { role: true },
  });
  const orgAdminCount = orgMembers.filter((m) => isOrgAdminRole(m.role)).length;

  const check = canEditMemberRole({
    actorRole: "OWNER",
    actorIsSuperAdmin: true,
    actorUserId: auth.user.id,
    targetRole: target.role,
    targetUserId: target.userId,
    nextRole: nextRoleRaw,
    orgAdminCount,
  });

  if (!check.ok) {
    return NextResponse.json({ error: check.error }, { status: 400 });
  }

  const updated = await prisma.orgMember.update({
    where: { id: target.id },
    data: { role: check.nextRole },
    select: {
      id: true,
      organizationId: true,
      userId: true,
      email: true,
      role: true,
      createdAt: true,
    },
  });
  invalidateSessionUserCache(updated.userId);

  const superAdmin = isSuperAdminEmail(updated.email);
  return NextResponse.json({
    member: {
      id: updated.id,
      organizationId: updated.organizationId,
      userId: updated.userId,
      email: updated.email,
      role: updated.role,
      accessTier: resolveAccessTier({
        email: updated.email,
        role: updated.role,
        isSuperAdmin: superAdmin,
      }),
      isSuperAdmin: superAdmin,
      createdAt: updated.createdAt.toISOString(),
    },
  });
}
