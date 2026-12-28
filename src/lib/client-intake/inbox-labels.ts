import type { ClientIntakeLinkSource, ClientIntakeLinkStatus } from "@prisma/client";
import { isClientIntakeInviteActive } from "@/lib/client-intake/dedupe-helpers";

export type InviteDisplayStatus =
  | "not_started"
  | "in_progress"
  | "revoked"
  | "expired"
  | "submitted";

export function inviteDisplayStatus(link: {
  revokedAt: Date | null;
  status: ClientIntakeLinkStatus;
  expiresAt: Date | null;
}): InviteDisplayStatus {
  if (link.status === "COMPLETED") return "submitted";
  if (link.revokedAt) return "revoked";
  if (!isClientIntakeInviteActive(link)) return "expired";
  if (link.status === "IN_PROGRESS") return "in_progress";
  return "not_started";
}

export const inviteStatusLabel: Record<InviteDisplayStatus, string> = {
  not_started: "Not started",
  in_progress: "In progress",
  revoked: "Revoked",
  expired: "Expired",
  submitted: "Submitted",
};

export const intakeSourceLabel: Record<ClientIntakeLinkSource, string> = {
  LAWYER: "Lawyer invite",
  FIRM_PORTAL: "Public link",
};