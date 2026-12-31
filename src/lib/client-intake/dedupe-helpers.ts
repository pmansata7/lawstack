import type { ClientIntakeLinkSource, ClientIntakeLinkStatus } from "@prisma/client";

export function normalizeClientIntakeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isClientIntakeLinkExpired(
  link: { expiresAt: Date | string | null },
  at = Date.now(),
): boolean {
  if (!link.expiresAt) return false;
  const ts =
    link.expiresAt instanceof Date
      ? link.expiresAt.getTime()
      : new Date(link.expiresAt).getTime();
  return Number.isFinite(ts) && ts < at;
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
  if (isClientIntakeLinkExpired(link, at)) return false;
  return true;
}

/**
 * True when a submitted intake link can be reused to upload documents to its matter
 * instead of creating a second intake. Expired links are still reusable because the
 * attorney can renew/extend their expiry while keeping the same intake link.
 */
export function isSubmittedIntakeLinkReusable(link: {
  revokedAt: Date | string | null;
  status: ClientIntakeLinkStatus;
  caseId: string | null;
}): boolean {
  if (link.revokedAt) return false;
  if (link.status !== "COMPLETED") return false;
  return Boolean(link.caseId);
}

const DEFAULT_RENEW_EXPIRY_DAYS = 30;
const MS_PER_DAY = 86_400_000;

/**
 * Computes the next expiresAt when reusing an existing intake link.
 * - `expiresInDays === null` removes expiry.
 * - `expiresInDays > 0` sets expiry `expiresInDays` days from `nowMs`.
 * - `expiresInDays === undefined` preserves an active expiry or auto-renews an expired one.
 */
export function computeRenewedIntakeExpiry(
  currentExpiresAt: Date | null,
  expiresInDays?: number | null,
  nowMs = Date.now(),
): Date | null {
  if (expiresInDays === null) return null;
  if (typeof expiresInDays === "number" && Number.isFinite(expiresInDays) && expiresInDays > 0) {
    return new Date(nowMs + expiresInDays * MS_PER_DAY);
  }
  if (isClientIntakeLinkExpired({ expiresAt: currentExpiresAt }, nowMs)) {
    return new Date(nowMs + DEFAULT_RENEW_EXPIRY_DAYS * MS_PER_DAY);
  }
  return currentExpiresAt;
}

/**
 * Public firm portal (`/start/[slug]`) session cookie reuse policy.
 * Reuses both in-progress intakes AND already-submitted intakes that are tied to a
 * matter (`caseId` set) so returning clients land on their upload screen instead of
 * accidentally creating a second intake.
 */
export function isFirmSessionLinkUsable(
  link: {
    organizationId: string;
    source: ClientIntakeLinkSource;
    revokedAt: Date | null;
    expiresAt: Date | null;
    status: ClientIntakeLinkStatus;
    intakePhase: string;
    caseId: string | null;
  } | null,
  organizationId: string,
  at = Date.now(),
): boolean {
  if (!link) return false;
  if (link.organizationId !== organizationId) return false;
  if (link.source !== "FIRM_PORTAL") return false;
  if (link.revokedAt) return false;
  if (isClientIntakeLinkExpired(link, at)) return false;
  if (link.status === "COMPLETED" && link.intakePhase === "complete") {
    return Boolean(link.caseId);
  }
  return true;
}