/**
 * Normalizes a pasted or typed one-time verification code from an auth email
 * (Supabase issues 6- or 8-digit codes depending on project auth settings).
 */
export function normalizeOtpCode(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, 8);
}

export function isValidOtpCode(raw: string): boolean {
  const digits = normalizeOtpCode(raw);
  return digits.length >= 6 && digits.length <= 8;
}
