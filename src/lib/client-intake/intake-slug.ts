const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export const RESERVED_INTAKE_SLUGS = new Set([
  "admin",
  "api",
  "dashboard",
  "intake",
  "login",
  "logout",
  "settings",
  "signup",
  "start",
  "www",
]);

export function normalizeIntakeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export type IntakeSlugValidation =
  | { ok: true; slug: string }
  | { ok: false; error: string };

export function validateIntakeSlug(raw: string): IntakeSlugValidation {
  const slug = normalizeIntakeSlug(raw);
  if (slug.length < 3) {
    return { ok: false, error: "Use at least 3 characters (letters, numbers, hyphens)." };
  }
  if (slug.length > 63) {
    return { ok: false, error: "Slug must be 63 characters or fewer." };
  }
  if (!SLUG_PATTERN.test(slug)) {
    return {
      ok: false,
      error: "Use lowercase letters, numbers, and hyphens only. No leading or trailing hyphens.",
    };
  }
  if (RESERVED_INTAKE_SLUGS.has(slug)) {
    return { ok: false, error: "This slug is reserved. Choose another." };
  }
  return { ok: true, slug };
}