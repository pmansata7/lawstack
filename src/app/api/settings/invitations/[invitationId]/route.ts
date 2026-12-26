import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth/session-from-request";
import { canInviteOrgMembers, resolveAccessTier } from "@/lib/auth/roles";
import {
  buildInvitationAcceptUrl,
  formatRoleLabelForInviteEmail,
  generateInvitationToken,
  getInvitationExpiryDate,
} from "@/lib/auth/invitations";
import { sendOrgInvitationEmail } from "@/lib/email/senders";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ invitationId: string }> },
) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!canInviteOrgMembers(session)) {
    return NextResponse.json(
      { error: "Only organization admins can resend invitations." },
      { status: 403 },
    );
  }

  const { invitationId } = await params;
  const existing = await prisma.orgInvitation.findFirst({
    where: {
      id: invitationId,
      organizationId: session.orgId,
    },
  });

  if (!existing) {
    return NextResponse.json(
      { error: "Invitation not found." },
      { status: 404 },
    );
  }

  if (existing.status !== "PENDING") {
    return NextResponse.json(
      { error: "Only pending invitations can be resent." },
      { status: 400 },
    );
  }

  const updated = await prisma.orgInvitation.update({
    where: { id: existing.id },
    data: {
      token: generateInvitationToken(),
      expiresAt: getInvitationExpiryDate(),
      invitedByUserId: session.id,
      invitedByEmail: session.email,
    },
  });

  const origin = req.nextUrl.origin;
  const inviteUrl = buildInvitationAcceptUrl(updated.token, origin);

  const emailResult = await sendOrgInvitationEmail({
    to: updated.email,
    orgName: session.orgName,
    actionUrl: inviteUrl,
    inviterEmail: session.email,
    roleLabel: formatRoleLabelForInviteEmail(updated.role),
    siteUrl: origin,
  });

  return NextResponse.json({
    invitation: {
      id: updated.id,
      email: updated.email,
      role: updated.role,
      accessTier: resolveAccessTier({
        email: updated.email,
        role: updated.role,
      }),
      status: "PENDING" as const,
      invitedByEmail: updated.invitedByEmail,
      expiresAt: updated.expiresAt.toISOString(),
      createdAt: updated.createdAt.toISOString(),
      acceptedAt: null,
      inviteUrl,
    },
    emailSent: emailResult.ok,
    emailWarning: emailResult.ok ? null : emailResult.error,
  });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ invitationId: string }> },
) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!canInviteOrgMembers(session)) {
    return NextResponse.json(
      { error: "Only organization admins can revoke invitations." },
      { status: 403 },
    );
  }

  const { invitationId } = await params;
  const existing = await prisma.orgInvitation.findFirst({
    where: {
      id: invitationId,
      organizationId: session.orgId,
    },
    select: { id: true, status: true },
  });

  if (!existing) {
    return NextResponse.json(
      { error: "Invitation not found." },
      { status: 404 },
    );
  }

  if (existing.status === "ACCEPTED") {
    return NextResponse.json(
      { error: "Accepted invitations cannot be revoked." },
      { status: 400 },
    );
  }

  await prisma.orgInvitation.update({
    where: { id: existing.id },
    data: {
      status: "REVOKED",
      revokedAt: new Date(),
    },
  });

  return NextResponse.json({ ok: true, id: existing.id });
}
