import type { ClientIntakeKind, ClientIntakeLink } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  isClientIntakeInviteActive,
  isSubmittedIntakeLinkReusable,
  normalizeClientIntakeEmail,
} from "@/lib/client-intake/dedupe-helpers";

export {
  computeRenewedIntakeExpiry,
  isClientIntakeInviteActive,
  isClientIntakeLinkExpired,
  isSubmittedIntakeLinkReusable,
  normalizeClientIntakeEmail,
} from "@/lib/client-intake/dedupe-helpers";

/** Reuse an open lawyer invite for the same client on the same matter (or unassigned bucket). */
export async function findActiveLawyerIntakeInvite(params: {
  organizationId: string;
  clientEmail: string;
  caseId: string | null;
  kind?: ClientIntakeKind;
}): Promise<ClientIntakeLink | null> {
  const email = normalizeClientIntakeEmail(params.clientEmail);
  if (!email) return null;

  const now = new Date();
  const active = await prisma.clientIntakeLink.findFirst({
    where: {
      organizationId: params.organizationId,
      source: "LAWYER",
      clientEmail: email,
      caseId: params.caseId,
      kind: params.kind ?? "CLIENT",
      revokedAt: null,
      status: { not: "COMPLETED" },
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    },
    orderBy: { createdAt: "desc" },
  });

  return active && isClientIntakeInviteActive(active, now.getTime()) ? active : null;
}

/**
 * Finds an already-submitted, non-revoked intake link for a matter (regardless of
 * whether it came from a lawyer invite or the firm's public link) so it can be reused
 * for document uploads instead of creating a second intake.
 */
export async function findReusableSubmittedIntakeForCase(params: {
  organizationId: string;
  caseId: string;
  clientEmail?: string | null;
  kind?: ClientIntakeKind;
}): Promise<ClientIntakeLink | null> {
  const submitted = await prisma.clientIntakeLink.findMany({
    where: {
      organizationId: params.organizationId,
      caseId: params.caseId,
      kind: params.kind ?? "CLIENT",
      status: "COMPLETED",
      revokedAt: null,
    },
    orderBy: [
      { completedAt: { sort: "desc", nulls: "last" } },
      { updatedAt: "desc" },
    ],
    take: 20,
  });

  const reusable = submitted.filter((link) => isSubmittedIntakeLinkReusable(link));
  if (reusable.length === 0) return null;

  const normalizedEmail = params.clientEmail
    ? normalizeClientIntakeEmail(params.clientEmail)
    : "";
  if (normalizedEmail) {
    const emailMatch = reusable.find(
      (link) =>
        link.clientEmail &&
        normalizeClientIntakeEmail(link.clientEmail) === normalizedEmail,
    );
    if (emailMatch) return emailMatch;
  }

  return reusable[0] ?? null;
}