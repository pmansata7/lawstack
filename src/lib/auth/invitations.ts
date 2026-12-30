import "server-only";

import crypto from "node:crypto";
import type { OrgRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getEmailSiteUrl } from "@/lib/email/config";
import {
  formatOrgRoleDisplay,
  isOrgAdminRole,
  resolveAccessTier,
  type AccessTier,
} from "@/lib/auth/roles";
import { invalidateSessionUserCache } from "@/lib/auth/build-session-user";

export const INVITATION_TTL_DAYS = 14;

export function generateInvitationToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function getInvitationExpiryDate(now = new Date()): Date {
  return new Date(now.getTime() + INVITATION_TTL_DAYS * 24 * 60 * 60 * 1000);
}

export function buildInvitationAcceptUrl(
  token: string,
  origin?: string | null,
): string {
  const base = (origin?.trim() || getEmailSiteUrl()).replace(/\/+$/, "");
  return `${base}/invite/${encodeURIComponent(token)}`;
}

export function isInvitationExpired(expiresAt: Date, now = new Date()): boolean {
  return expiresAt.getTime() <= now.getTime();
}

export type EffectiveInvitationStatus =
  | "PENDING"
  | "EXPIRED"
  | "ACCEPTED"
  | "REVOKED";

export interface PublicInvitationPreview {
  organizationName: string;
  organizationType: string;
  email: string;
  role: OrgRole;
  roleLabel: string;
  accessTier: AccessTier;
  invitedByEmail: string;
  status: EffectiveInvitationStatus;
  expiresAt: string;
}

export async function getPublicInvitationByToken(
  token: string,
): Promise<PublicInvitationPreview | null> {
  const trimmed = token.trim();
  if (!trimmed) return null;

  const invitation = await prisma.orgInvitation.findUnique({
    where: { token: trimmed },
    include: {
      organization: {
        select: {
          name: true,
          type: true,
        },
      },
    },
  });

  if (!invitation) return null;

  const effectiveStatus: EffectiveInvitationStatus =
    invitation.status === "PENDING" && isInvitationExpired(invitation.expiresAt)
      ? "EXPIRED"
      : invitation.status;

  return {
    organizationName: invitation.organization.name,
    organizationType: invitation.organization.type,
    email: invitation.email,
    role: invitation.role,
    roleLabel: formatOrgRoleDisplay(invitation.role),
    accessTier: resolveAccessTier({
      email: invitation.email,
      role: invitation.role,
    }),
    invitedByEmail: invitation.invitedByEmail,
    status: effectiveStatus,
    expiresAt: invitation.expiresAt.toISOString(),
  };
}

export type AcceptInvitationResult =
  | {
      ok: true;
      organizationId: string;
      organizationName: string;
      role: OrgRole;
      alreadyMember: boolean;
    }
  | {
      ok: false;
      status: number;
      error: string;
    };

export async function acceptInvitationForUser(params: {
  token: string;
  userId: string;
  email: string;
}): Promise<AcceptInvitationResult> {
  const trimmedToken = params.token.trim();
  const normalizedEmail = params.email.trim().toLowerCase();

  if (!trimmedToken) {
    return { ok: false, status: 400, error: "Invitation token is required." };
  }

  const [invitation, existingMemberships] = await Promise.all([
    prisma.orgInvitation.findUnique({
      where: { token: trimmedToken },
      include: {
        organization: {
          select: { id: true, name: true },
        },
      },
    }),
    prisma.orgMember.findMany({
      where: { userId: params.userId },
      select: { organizationId: true, role: true },
    }),
  ]);

  return completeInvitationAcceptance({
    invitation,
    existingMemberships,
    userId: params.userId,
    normalizedEmail,
  });
}

async function completeInvitationAcceptance({
  invitation,
  existingMemberships,
  userId,
  normalizedEmail,
}: {
  invitation: {
    id: string;
    organizationId: string;
    email: string;
    role: OrgRole;
    status: "PENDING" | "ACCEPTED" | "REVOKED";
    expiresAt: Date;
    organization: { id: string; name: string };
  } | null;
  existingMemberships: Array<{ organizationId: string; role: OrgRole }>;
  userId: string;
  normalizedEmail: string;
}): Promise<AcceptInvitationResult> {
  if (!invitation) {
    return { ok: false, status: 404, error: "Invitation not found." };
  }

  if (invitation.status === "REVOKED") {
    return {
      ok: false,
      status: 410,
      error: "This invitation has been revoked by an organization admin.",
    };
  }

  const existingInTarget = existingMemberships.find(
    (m) => m.organizationId === invitation.organizationId,
  );

  if (invitation.status === "ACCEPTED") {
    if (existingInTarget) {
      return {
        ok: true,
        organizationId: invitation.organizationId,
        organizationName: invitation.organization.name,
        role: existingInTarget.role,
        alreadyMember: true,
      };
    }
    return {
      ok: false,
      status: 410,
      error: "This invitation has already been used.",
    };
  }

  if (isInvitationExpired(invitation.expiresAt)) {
    return {
      ok: false,
      status: 410,
      error: "This invitation has expired. Ask your organization admin to resend it.",
    };
  }

  if (invitation.email.trim().toLowerCase() !== normalizedEmail) {
    return {
      ok: false,
      status: 403,
      error: `This invitation was sent to ${invitation.email}. Sign in with that email address to accept it.`,
    };
  }

  if (existingInTarget) {
    await prisma.orgInvitation.update({
      where: { id: invitation.id },
      data: {
        status: "ACCEPTED",
        acceptedAt: new Date(),
        acceptedByUserId: userId,
      },
    });
    return {
      ok: true,
      organizationId: invitation.organizationId,
      organizationName: invitation.organization.name,
      role: existingInTarget.role,
      alreadyMember: true,
    };
  }

  if (existingMemberships.length > 0) {
    return {
      ok: false,
      status: 409,
      error:
        "Your account already belongs to another Lawstack organization. Use a different email address or ask an admin for assistance.",
    };
  }

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.orgMember.create({
      data: {
        organizationId: invitation.organizationId,
        userId,
        email: normalizedEmail,
        role: invitation.role,
      },
    });

    await tx.orgInvitation.update({
      where: { id: invitation.id },
      data: {
        status: "ACCEPTED",
        acceptedAt: now,
        acceptedByUserId: userId,
      },
    });

    await tx.orgInvitation.updateMany({
      where: {
        organizationId: invitation.organizationId,
        email: normalizedEmail,
        status: "PENDING",
        id: { not: invitation.id },
      },
      data: {
        status: "REVOKED",
        revokedAt: now,
      },
    });
  });

  invalidateSessionUserCache(userId);

  return {
    ok: true,
    organizationId: invitation.organizationId,
    organizationName: invitation.organization.name,
    role: invitation.role,
    alreadyMember: false,
  };
}

export async function tryAcceptPendingInvitationOnProvision(params: {
  userId: string;
  email: string;
  inviteToken?: string | null;
  allowEmailFallback?: boolean;
}): Promise<{ orgId: string; role: OrgRole } | null> {
  const normalizedEmail = params.email.trim().toLowerCase();

  if (params.inviteToken?.trim()) {
    const accepted = await acceptInvitationForUser({
      token: params.inviteToken.trim(),
      userId: params.userId,
      email: normalizedEmail,
    });
    if (accepted.ok) {
      return { orgId: accepted.organizationId, role: accepted.role };
    }
    return null;
  }

  if (!params.allowEmailFallback) {
    return null;
  }

  const [pending, existingMemberships] = await Promise.all([
    prisma.orgInvitation.findFirst({
      where: {
        email: { equals: normalizedEmail, mode: "insensitive" },
        status: "PENDING",
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
      include: {
        organization: {
          select: { id: true, name: true },
        },
      },
    }),
    prisma.orgMember.findMany({
      where: { userId: params.userId },
      select: { organizationId: true, role: true },
    }),
  ]);

  if (!pending) return null;

  const accepted = await completeInvitationAcceptance({
    invitation: pending,
    existingMemberships,
    userId: params.userId,
    normalizedEmail,
  });
  if (accepted.ok) {
    return { orgId: accepted.organizationId, role: accepted.role };
  }
  return null;
}

export function formatRoleLabelForInviteEmail(role: string): string {
  if (isOrgAdminRole(role)) {
    return "Org Admin";
  }
  return `End User · ${formatOrgRoleDisplay(role)}`;
}
