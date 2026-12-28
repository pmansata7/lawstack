import type { ClientIntakeLinkStatus } from "@prisma/client";

export function normalizeClientIntakeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isClientIntakeInviteActive(
  link: {
    revokedAt: Date | null;
    status: ClientIntakeLinkStatus;
    expiresAt: Date | null;
  },
  at = Date.now(),
): boolean {
  if (link.revokedAt) return false;
  if (link.status === "COMPLETED") return false;
  if (link.expiresAt && link.expiresAt.getTime() < at) return false;
  return true;
}