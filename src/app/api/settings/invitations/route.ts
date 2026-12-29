import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth/session-from-request";
import {
  canInviteOrgMembers,
  parseOrgInvitationInput,
  resolveAccessTier,
} from "@/lib/auth/roles";
import {
  buildInvitationAcceptUrl,
  formatRoleLabelForInviteEmail,
  generateInvitationToken,
  getInvitationExpiryDate,
  isInvitationExpired,
} from "@/lib/auth/invitations";
import { sendOrgInvitationEmail } from "@/lib/email/senders";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!canInviteOrgMembers(session)) {
    return NextResponse.json(
      { error: "Only organization admins can view invitations." },
      { status: 403 },
    );
  }

  const origin = req.nextUrl.origin;
  const invitations = await prisma.orgInvitation.findMany({
    where: { organizationId: session.orgId },
    orderBy: [{ createdAt: "desc" }],
    take: 50,
  });

  return NextResponse.json({
    invitations: invitations.map((inv) => {
      const expired =
        inv.status === "PENDING" && isInvitationExpired(inv.expiresAt);
      const effectiveStatus = expired ? "EXPIRED" : inv.status;
      return {
        id: inv.id,
        email: inv.email,
        role: inv.role,
        accessTier: resolveAccessTier({ email: inv.email, role: inv.role }),
        status: effectiveStatus,
        invitedByEmail: inv.invitedByEmail,
        expiresAt: inv.expiresAt.toISOString(),
        createdAt: inv.createdAt.toISOString(),
        acceptedAt: inv.acceptedAt ? inv.acceptedAt.toISOString() : null,
        inviteUrl:
          effectiveStatus === "PENDING"
            ? buildInvitationAcceptUrl(inv.token, origin)
            : null,
      };
    }),
  });
}

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!canInviteOrgMembers(session)) {
    return NextResponse.json(
      { error: "Only organization admins can invite users." },
      { status: 403 },
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = parseOrgInvitationInput(body, session);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const { email, role } = parsed.data;

  const [existingMember, existingPending] = await Promise.all([
    prisma.orgMember.findFirst({
      where: {
        organizationId: session.orgId,
        email: { equals: email, mode: "insensitive" },
      },
      select: { id: true },
    }),
    prisma.orgInvitation.findFirst({
      where: {
        organizationId: session.orgId,
        email: { equals: email, mode: "insensitive" },
        status: "PENDING",
      },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    }),
  ]);

  if (existingMember) {
    return NextResponse.json(
      { error: "This email is already a member of your organization." },
      { status: 409 },
    );
  }

  const token = generateInvitationToken();
  const expiresAt = getInvitationExpiryDate();

  const invitation = existingPending
    ? await prisma.orgInvitation.update({
        where: { id: existingPending.id },
        data: {
          email,
          role,
          token,
          expiresAt,
          invitedByUserId: session.id,
          invitedByEmail: session.email,
        },
      })
    : await prisma.orgInvitation.create({
        data: {
          organizationId: session.orgId,
          email,
          role,
          token,
          status: "PENDING",
          invitedByUserId: session.id,
          invitedByEmail: session.email,
          expiresAt,
        },
      });

  const origin = req.nextUrl.origin;
  const inviteUrl = buildInvitationAcceptUrl(invitation.token, origin);

  const emailResult = await sendOrgInvitationEmail({
    to: invitation.email,
    orgName: session.orgName,
    actionUrl: inviteUrl,
    inviterEmail: session.email,
    roleLabel: formatRoleLabelForInviteEmail(invitation.role),
    siteUrl: origin,
  });

  return NextResponse.json(
    {
      invitation: {
        id: invitation.id,
        email: invitation.email,
        role: invitation.role,
        accessTier: resolveAccessTier({
          email: invitation.email,
          role: invitation.role,
        }),
        status: "PENDING" as const,
        invitedByEmail: invitation.invitedByEmail,
        expiresAt: invitation.expiresAt.toISOString(),
        createdAt: invitation.createdAt.toISOString(),
        acceptedAt: null,
        inviteUrl,
      },
      emailSent: emailResult.ok,
      emailWarning: emailResult.ok ? null : emailResult.error,
      refreshedExisting: Boolean(existingPending),
    },
    { status: existingPending ? 200 : 201 },
  );
}
