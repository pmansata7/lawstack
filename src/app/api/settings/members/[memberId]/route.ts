import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth/session-from-request";
import {
  canEditMemberRole,
  canManageOrgMembers,
  canRemoveOrgMember,
  isOrgAdminRole,
  resolveAccessTier,
} from "@/lib/auth/roles";
import { isSuperAdminEmail } from "@/lib/auth/super-admin";
import { invalidateSessionUserCache } from "@/lib/auth/build-session-user";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ memberId: string }> },
) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!canManageOrgMembers(session)) {
    return NextResponse.json(
      { error: "Only organization admins can change member roles." },
      { status: 403 },
    );
  }

  const { memberId } = await params;
  const body = await req.json().catch(() => null);
  const nextRoleRaw =
    body && typeof body === "object" && typeof body.role === "string"
      ? body.role
      : "";

  const members = await prisma.orgMember.findMany({
    where: { organizationId: session.orgId },
    select: {
      id: true,
      userId: true,
      email: true,
      role: true,
      createdAt: true,
    },
  });

  const target = members.find((m) => m.id === memberId);
  if (!target) {
    return NextResponse.json(
      { error: "Organization member not found." },
      { status: 404 },
    );
  }

  const orgAdminCount = members.filter((m) => isOrgAdminRole(m.role)).length;
  const check = canEditMemberRole({
    actorRole: session.role,
    actorIsSuperAdmin: session.isSuperAdmin,
    actorUserId: session.id,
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
      userId: updated.userId,
      email: updated.email,
      role: updated.role,
      accessTier: resolveAccessTier({
        email: updated.email,
        role: updated.role,
        isSuperAdmin: superAdmin,
      }),
      isSuperAdmin: superAdmin,
      isCurrentUser: updated.userId === session.id,
      createdAt: updated.createdAt.toISOString(),
    },
  });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ memberId: string }> },
) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!canManageOrgMembers(session)) {
    return NextResponse.json(
      { error: "Only organization admins can remove members." },
      { status: 403 },
    );
  }

  const { memberId } = await params;

  const members = await prisma.orgMember.findMany({
    where: { organizationId: session.orgId },
    select: {
      id: true,
      userId: true,
      email: true,
      role: true,
    },
  });

  const target = members.find((m) => m.id === memberId);
  if (!target) {
    return NextResponse.json(
      { error: "Organization member not found." },
      { status: 404 },
    );
  }

  const orgAdminCount = members.filter((m) => isOrgAdminRole(m.role)).length;
  const check = canRemoveOrgMember({
    actorRole: session.role,
    actorIsSuperAdmin: session.isSuperAdmin,
    actorUserId: session.id,
    targetRole: target.role,
    targetUserId: target.userId,
    orgAdminCount,
  });

  if (!check.ok) {
    return NextResponse.json({ error: check.error }, { status: 400 });
  }

  await prisma.orgMember.delete({
    where: { id: target.id },
  });
  invalidateSessionUserCache(target.userId);

  return NextResponse.json({ ok: true, id: target.id });
}
