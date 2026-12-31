/**
 * Pure crypto helpers for the intake access lock (no DB or framework imports).
 * Safe to import from node:test unit tests.
 */
import {
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";
import {
  INTAKE_ACCESS_CODE_LENGTH,
  INTAKE_ACCESS_TICKET_TTL_MS,
} from "./intake-access-contract.ts";

/** An intake is locked once it has been opened in a browser (or created with contact details). */
export function isIntakeAccessLocked(link: {
  accessStartedAt: Date | string | null;
}): boolean {
  return link.accessStartedAt !== null && link.accessStartedAt !== undefined;
}

export function generateIntakeAccessKey(): string {
  return randomBytes(32).toString("base64url");
}

/** Six-digit one-time code, zero-padded so it can be typed as shown. */
export function generateIntakeAccessCode(): string {
  return String(randomInt(0, 10 ** INTAKE_ACCESS_CODE_LENGTH)).padStart(
    INTAKE_ACCESS_CODE_LENGTH,
    "0",
  );
}

/** Accepts "123456", "123 456", "123-456"; returns null for anything else. */
export function normalizeIntakeAccessCode(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const digits = input.replace(/\D/g, "");
  if (digits.length !== INTAKE_ACCESS_CODE_LENGTH) return null;
  if (!/^\d+$/.test(input.replace(/[\s-]/g, ""))) return null;
  return digits;
}

function hmac(secret: string, payload: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** HMAC of the code keyed by the link's own secret, so a leaked DB row cannot reveal codes. */
export function hashIntakeAccessCode(accessKey: string, code: string): string {
  return hmac(accessKey, `code:${code}`);
}

export function intakeAccessCodesMatch(expectedHash: string, candidateHash: string): boolean {
  return safeEqual(expectedHash, candidateHash);
}

/**
 * Signed, stateless ticket bound to one intake link. It is held by the tab in
 * sessionStorage, so it disappears when the tab is closed.
 */
export function issueIntakeAccessToken(
  link: { id: string; accessKey: string },
  nowMs = Date.now(),
): string | null {
  if (!link.accessKey) return null;
  const payload = `${link.id}.${nowMs + INTAKE_ACCESS_TICKET_TTL_MS}`;
  return `${payload}.${hmac(link.accessKey, payload)}`;
}

export function verifyIntakeAccessToken(
  link: { id: string; accessKey: string | null },
  ticket: string | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (!link.accessKey || !ticket) return false;
  const parts = ticket.split(".");
  if (parts.length !== 3) return false;
  const [id, expiresAt, signature] = parts;
  if (id !== link.id || !/^\d+$/.test(expiresAt)) return false;
  if (Number(expiresAt) <= nowMs) return false;
  return safeEqual(signature, hmac(link.accessKey, `${id}.${expiresAt}`));
}

/** Shows the client which mailbox the code goes to without exposing the full address. */
export function maskIntakeAccessEmail(email: string | null | undefined): string | null {
  const value = email?.trim().toLowerCase();
  if (!value) return null;
  const at = value.lastIndexOf("@");
  if (at <= 0) return "***";
  const local = value.slice(0, at);
  const domain = value.slice(at);
  return `${local.slice(0, 1)}***${domain}`;
}
