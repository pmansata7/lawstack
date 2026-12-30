/**
 * Sanitizes a post-login `redirect` query parameter so only safe same-origin
 * relative paths are allowed, blocking protocol-relative (`//evil.com`),
 * backslash (`/\evil.com`), control-character, and external URL open redirects.
 */
export function sanitizeLoginRedirect(
  raw: string | null | undefined,
  fallback = "/dashboard",
): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/")) return fallback;
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f\u007f\\]/.test(trimmed)) return fallback;

  try {
    const decoded = decodeURIComponent(trimmed);
    if (decoded.startsWith("//") || decoded.startsWith("/\\")) return fallback;
    if (/[\u0000-\u001f\u007f\\]/.test(decoded)) return fallback;
  } catch {
    return fallback;
  }

  try {
    const parsed = new URL(trimmed, "https://lawstack.internal");
    if (parsed.origin !== "https://lawstack.internal") return fallback;
    if (parsed.pathname.startsWith("//")) return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}
