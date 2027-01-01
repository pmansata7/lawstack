import type { ClientIntakeLink } from "@prisma/client";
import { hasRequiredClientContact } from "./contact.ts";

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

type IntakeLinkForUploadOffer = Pick<
  ClientIntakeLink,
  | "caseId"
  | "revokedAt"
  | "expiresAt"
  | "status"
  | "clientName"
  | "clientEmail"
  | "clientPhone"
>;

/**
 * Whether the public intake page should offer document uploads. Links tied to a matter
 * can always upload (during intake and after submit). Standalone in-progress links can
 * also offer uploads once the client's contact details are saved, because the first
 * upload (or meta load) provisions a matter to hold the files.
 */
export function clientIntakeLinkCanOfferDocumentUpload(
  link: IntakeLinkForUploadOffer | null,
  at = Date.now(),
): boolean {
  if (!link) return false;
  if (link.revokedAt) return false;
  if (link.expiresAt && link.expiresAt.getTime() < at) return false;
  if (link.caseId) return true;
  if (link.status === "COMPLETED") return false;
  return hasRequiredClientContact(link);
}