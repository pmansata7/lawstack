/**
 * Pure policy helpers for the public firm intake (`/start/[slug]`) lifecycle.
 * Safe to import in client components, server routes, and node:test unit tests
 * (zero DB/SDK dependencies).
 *
 * Policy:
 * - Law-firm invitations are ONLY created by the law firm (`source === "LAWYER"`).
 * - Public firm intake drafts (`source === "FIRM_PORTAL"`) are NOT shown to the law firm
 *   until the client finishes and submits all details (`status === "COMPLETED"`).
 * - Public intake drafts expire 30 days after creation.
 * - 7 days before expiration, the client is emailed that their intake link and details
 *   will be deleted so they can choose to submit or let it be deleted.
 * - After 30 days, unfinished public intake drafts are deleted automatically.
 */

export type IntakeLinkSourceValue = "LAWYER" | "FIRM_PORTAL";
export type IntakeLinkStatusValue = "PENDING" | "IN_PROGRESS" | "COMPLETED";

export const PUBLIC_INTAKE_EXPIRY_DAYS = 30;
export const PUBLIC_INTAKE_WARNING_DAYS_BEFORE_EXPIRY = 7;
export const PUBLIC_INTAKE_MS_PER_DAY = 86_400_000;
export const PUBLIC_INTAKE_COOKIE_MAX_AGE_SEC =
  60 * 60 * 24 * PUBLIC_INTAKE_EXPIRY_DAYS;

function toTimestampMs(value: Date | string | null | undefined): number | null {
  if (!value) return null;
  const ts = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isFinite(ts) ? ts : null;
}

export function computePublicIntakeExpiresAt(fromMs = Date.now()): Date {
  return new Date(fromMs + PUBLIC_INTAKE_EXPIRY_DAYS * PUBLIC_INTAKE_MS_PER_DAY);
}

export function computePublicIntakeWarningCutoff(nowMs = Date.now()): Date {
  return new Date(
    nowMs + PUBLIC_INTAKE_WARNING_DAYS_BEFORE_EXPIRY * PUBLIC_INTAKE_MS_PER_DAY,
  );
}

export function daysUntilPublicIntakeDeletion(
  expiresAt: Date | string,
  nowMs = Date.now(),
): number {
  const ts = toTimestampMs(expiresAt);
  if (ts === null) return PUBLIC_INTAKE_WARNING_DAYS_BEFORE_EXPIRY;
  const diff = ts - nowMs;
  if (diff <= 0) return 0;
  return Math.max(1, Math.ceil(diff / PUBLIC_INTAKE_MS_PER_DAY));
}

/**
 * Only law-firm-initiated invitations appear in the firm's Invitations tab.
 * Public firm portal sessions (`FIRM_PORTAL`) are never firm invitations.
 */
export function isLawFirmInvitation(link: {
  source: IntakeLinkSourceValue;
  status: IntakeLinkStatusValue;
}): boolean {
  return link.source === "LAWYER" && link.status !== "COMPLETED";
}

/**
 * Whether an intake link should be visible anywhere inside the law firm workspace.
 * - `LAWYER` links are always visible (open invitations + submitted intakes).
 * - `FIRM_PORTAL` links are hidden until actually completed and submitted with all details.
 */
export function isIntakeLinkVisibleToLawFirm(link: {
  source: IntakeLinkSourceValue;
  status: IntakeLinkStatusValue;
  completedAt?: Date | string | null;
  caseId?: string | null;
}): boolean {
  if (link.source === "LAWYER") return true;
  if (link.status !== "COMPLETED") return false;
  return Boolean(link.completedAt || link.caseId);
}

/**
 * True when an unfinished public intake draft is within the 7-day pre-deletion window
 * and has not yet been sent its deletion warning email.
 */
export function shouldSendPublicIntakeExpiryWarning(
  link: {
    source: IntakeLinkSourceValue;
    status: IntakeLinkStatusValue;
    caseId: string | null;
    uploadMatterProvisionedAt?: Date | string | null;
    revokedAt: Date | string | null;
    clientEmail: string | null;
    expiresAt: Date | string | null;
    expiryWarningSentAt: Date | string | null;
  },
  nowMs = Date.now(),
): boolean {
  if (link.source !== "FIRM_PORTAL") return false;
  if (link.status === "COMPLETED") return false;
  if (link.caseId && !link.uploadMatterProvisionedAt) return false;
  if (link.revokedAt) return false;
  if (!link.clientEmail?.trim()) return false;
  if (link.expiryWarningSentAt) return false;

  const expiresMs = toTimestampMs(link.expiresAt);
  if (expiresMs === null) return false;

  const warningCutoffMs =
    nowMs + PUBLIC_INTAKE_WARNING_DAYS_BEFORE_EXPIRY * PUBLIC_INTAKE_MS_PER_DAY;
  return expiresMs > nowMs && expiresMs <= warningCutoffMs;
}

/**
 * True when an unfinished public intake draft has passed its 30-day completion window
 * and should be permanently deleted.
 */
export function shouldDeleteExpiredPublicIntake(
  link: {
    source: IntakeLinkSourceValue;
    status: IntakeLinkStatusValue;
    caseId: string | null;
    uploadMatterProvisionedAt?: Date | string | null;
    expiresAt: Date | string | null;
    createdAt?: Date | string | null;
  },
  nowMs = Date.now(),
): boolean {
  if (link.source !== "FIRM_PORTAL") return false;
  if (link.status === "COMPLETED") return false;
  if (link.caseId && !link.uploadMatterProvisionedAt) return false;

  const expiresMs = toTimestampMs(link.expiresAt);
  if (expiresMs !== null) {
    return expiresMs <= nowMs;
  }

  const createdMs = toTimestampMs(link.createdAt);
  if (createdMs !== null) {
    return (
      createdMs + PUBLIC_INTAKE_EXPIRY_DAYS * PUBLIC_INTAKE_MS_PER_DAY <= nowMs
    );
  }

  return false;
}
