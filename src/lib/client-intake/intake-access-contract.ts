/**
 * Shared constants for the intake access lock. No Node or server imports: this file is
 * bundled into the public intake client as well as used by route handlers.
 */

/** Request header carrying the tab-scoped access ticket. */
export const INTAKE_ACCESS_HEADER = "x-intake-access";
/** Response header carrying a ticket issued alongside a mutation on a not-yet-started intake. */
export const INTAKE_ACCESS_TICKET_HEADER = "x-intake-access-ticket";
/** Body code and browser event name used when a request needs the emailed one-time code. */
export const INTAKE_ACCESS_REQUIRED = "ACCESS_REQUIRED";
/** Browser event fired when an intake request is refused because the tab lacks a valid ticket. */
export const INTAKE_ACCESS_REQUIRED_EVENT = "lawstack:intake-access-required";

export const INTAKE_ACCESS_REQUIRED_MESSAGE =
  "Enter the security code emailed to you to open this intake.";

/** A ticket lives as long as the tab that obtained it; this caps its usable lifetime. */
export const INTAKE_ACCESS_TICKET_TTL_MS = 30 * 86_400_000;
export const INTAKE_ACCESS_CODE_TTL_MS = 10 * 60_000;
export const INTAKE_ACCESS_CODE_RESEND_COOLDOWN_MS = 60_000;
export const INTAKE_ACCESS_MAX_ATTEMPTS = 5;
export const INTAKE_ACCESS_CODE_LENGTH = 6;

export function intakeAccessStorageKey(token: string): string {
  return `ls_intake_access:${token}`;
}
