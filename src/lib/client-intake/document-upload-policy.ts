import type { ClientIntakeLink } from "@prisma/client";

type IntakeLinkForUpload = Pick<
  ClientIntakeLink,
  "caseId" | "revokedAt" | "expiresAt"
>;

export function clientIntakeLinkAllowsDocumentUpload(
  link: IntakeLinkForUpload | null,
): link is IntakeLinkForUpload & { caseId: string } {
  if (!link) return false;
  if (link.revokedAt) return false;
  if (link.expiresAt && link.expiresAt.getTime() < Date.now()) return false;
  return Boolean(link.caseId);
}