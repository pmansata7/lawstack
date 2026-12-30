import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import type { OrgType } from "@prisma/client";
import { sendWelcomeEmail } from "@/lib/email/senders";
import { tryAcceptPendingInvitationOnProvision } from "@/lib/auth/invitations";
import { invalidateSessionUserCache } from "@/lib/auth/build-session-user";

const VALID_ORG_TYPES = new Set<string>(["LAW_FIRM", "IN_HOUSE", "COURT"]);

function normalizeOrgType(orgType: string | undefined): OrgType {
  if (orgType && VALID_ORG_TYPES.has(orgType)) {
    return orgType as OrgType;
  }
  return "LAW_FIRM";
}

export async function provisionOrganizationForUser({
  userId,
  email,
  orgName,
  orgType,
  fullName,
  inviteToken,
  allowEmailInviteLookup = false,
  skipExistingCheck = false,
}: {
  userId: string;
  email: string;
  orgName: string;
  orgType?: string;
  fullName?: string | null;
  inviteToken?: string | null;
  allowEmailInviteLookup?: boolean;
  skipExistingCheck?: boolean;
}) {
  if (!skipExistingCheck) {
    const existing = await prisma.orgMember.findFirst({
      where: { userId },
      select: { organizationId: true },
    });

    if (existing) {
      return { orgId: existing.organizationId, created: false as const };
    }
  }

  const invitedMembership = await tryAcceptPendingInvitationOnProvision({
    userId,
    email,
    inviteToken,
    allowEmailFallback: allowEmailInviteLookup,
  });

  if (invitedMembership) {
    invalidateSessionUserCache(userId);
    return {
      orgId: invitedMembership.orgId,
      created: false as const,
      joinedViaInvite: true as const,
    };
  }

  const normalizedType = normalizeOrgType(orgType);
  const resolvedOrgName = orgName.trim() || "My Organization";

  const org = await prisma.organization.create({
    data: {
      name: resolvedOrgName,
      type: normalizedType,
      members: {
        create: {
          userId,
          email,
          role: "OWNER",
        },
      },
    },
    select: { id: true, name: true },
  });

  invalidateSessionUserCache(userId);

  const deliverWelcomeEmail = async () => {
    try {
      await sendWelcomeEmail({
        to: email,
        orgName: org.name,
        orgType: normalizedType,
        fullName: fullName ?? null,
      });
    } catch (welcomeError) {
      console.error("[email] Welcome email failed:", welcomeError);
    }
  };

  try {
    after(deliverWelcomeEmail);
  } catch {
    void deliverWelcomeEmail();
  }

  return { orgId: org.id, created: true as const };
}
