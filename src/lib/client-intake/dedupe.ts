import type { ClientIntakeLink } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { isClientIntakeInviteActive, normalizeClientIntakeEmail } from "@/lib/client-intake/dedupe-helpers";

export { normalizeClientIntakeEmail, isClientIntakeInviteActive } from "@/lib/client-intake/dedupe-helpers";

/** Reuse an open lawyer invite for the same client on the same matter (or unassigned bucket). */
export async function findActiveLawyerIntakeInvite(params: {
  organizationId: string;
  clientEmail: string;
  caseId: string | null;
}): Promise<ClientIntakeLink | null> {
  const email = normalizeClientIntakeEmail(params.clientEmail);
  if (!email) return null;

  const candidates = await prisma.clientIntakeLink.findMany({
    where: {
      organizationId: params.organizationId,
      source: "LAWYER",
      clientEmail: email,
      caseId: params.caseId,
      revokedAt: null,
      status: { not: "COMPLETED" },
    },
    orderBy: { createdAt: "desc" },
    take: 5,
  });

  const active = candidates.find((link) => isClientIntakeInviteActive(link));
  return active ?? null;
}