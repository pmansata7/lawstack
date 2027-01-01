/**
 * Pure client contact validation, normalization, and formatting helpers for public intake.
 * Safe to import in both client components and server routes (zero DB/SDK dependencies).
 */
import {
  intakeKindContactLabel,
  type ClientIntakeKindValue,
} from "./intake-kind.ts";

export type ClientIntakeContact = {
  name: string;
  email: string;
  phone: string;
};

export type ClientIntakeContactValidationResult =
  | { ok: true; contact: ClientIntakeContact }
  | {
      ok: false;
      error: string;
      fieldErrors: Partial<Record<"name" | "email" | "phone", string>>;
    };

export const CLIENT_CONTACT_REQUIRED_ERROR =
  "Please provide your full name, email address, and phone number so your legal team can reach you.";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_NAME_LENGTH = 120;
const MAX_EMAIL_LENGTH = 254;
const MAX_PHONE_LENGTH = 40;
const MIN_PHONE_DIGITS = 7;
const MAX_PHONE_DIGITS = 15;

export function normalizeClientName(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/\s+/g, " ").trim();
}

export function normalizeClientEmail(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.trim().toLowerCase();
}

export function normalizeClientPhone(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/\s+/g, " ").trim();
}

export function isValidClientEmail(email: string): boolean {
  const normalized = normalizeClientEmail(email);
  return (
    normalized.length >= 5 &&
    normalized.length <= MAX_EMAIL_LENGTH &&
    EMAIL_RE.test(normalized)
  );
}

export function isValidClientPhone(phone: string): boolean {
  const normalized = normalizeClientPhone(phone);
  if (!normalized || normalized.length > MAX_PHONE_LENGTH) return false;
  // Allow digits, spaces, +, -, parentheses, dots, and optional "ext"/"x" suffix.
  if (!/^[+\d()\s.\-xXeEtT]+$/.test(normalized)) return false;
  const digits = normalized.replace(/\D/g, "");
  return digits.length >= MIN_PHONE_DIGITS && digits.length <= MAX_PHONE_DIGITS;
}

export function validateClientIntakeContact(input: {
  name?: unknown;
  email?: unknown;
  phone?: unknown;
}): ClientIntakeContactValidationResult {
  const name = normalizeClientName(input.name);
  const email = normalizeClientEmail(input.email);
  const phone = normalizeClientPhone(input.phone);

  const fieldErrors: Partial<Record<"name" | "email" | "phone", string>> = {};

  if (name.length < 2) {
    fieldErrors.name = "Enter your full name.";
  } else if (name.length > MAX_NAME_LENGTH) {
    fieldErrors.name = `Name must be ${MAX_NAME_LENGTH} characters or fewer.`;
  }

  if (!email) {
    fieldErrors.email = "Enter your email address.";
  } else if (!isValidClientEmail(email)) {
    fieldErrors.email = "Enter a valid email address.";
  }

  if (!phone) {
    fieldErrors.phone = "Enter your phone number.";
  } else if (!isValidClientPhone(phone)) {
    fieldErrors.phone = "Enter a valid phone number (at least 7 digits).";
  }

  const firstError = fieldErrors.name ?? fieldErrors.email ?? fieldErrors.phone;
  if (firstError) {
    return { ok: false, error: firstError, fieldErrors };
  }

  return { ok: true, contact: { name, email, phone } };
}

export function hasRequiredClientContact(link: {
  clientName?: string | null;
  clientEmail?: string | null;
  clientPhone?: string | null;
}): boolean {
  return validateClientIntakeContact({
    name: link.clientName,
    email: link.clientEmail,
    phone: link.clientPhone,
  }).ok;
}

export function formatClientContactFact(contact: {
  clientName?: string | null;
  clientEmail?: string | null;
  clientPhone?: string | null;
}): string | null {
  return formatIntakeContactFact(contact, "CLIENT");
}

export function formatIntakeContactFact(
  contact: {
    clientName?: string | null;
    clientEmail?: string | null;
    clientPhone?: string | null;
  },
  kind: ClientIntakeKindValue = "CLIENT",
): string | null {
  const parts = [
    contact.clientName?.trim() ? `Name: ${contact.clientName.trim()}` : null,
    contact.clientEmail?.trim() ? `Email: ${contact.clientEmail.trim()}` : null,
    contact.clientPhone?.trim() ? `Phone: ${contact.clientPhone.trim()}` : null,
  ].filter((part): part is string => Boolean(part));

  if (parts.length === 0) return null;
  return `${intakeKindContactLabel[kind] ?? intakeKindContactLabel.CLIENT} — ${parts.join(" · ")}`;
}
