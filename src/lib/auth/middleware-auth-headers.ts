import { createHmac, timingSafeEqual } from "node:crypto";

/** Set by `updateSession` after a successful `getUser()`; stripped and re-set each request. */
export const MIDDLEWARE_AUTH_USER_ID_HEADER = "x-lawstack-auth-user-id";
export const MIDDLEWARE_AUTH_EMAIL_HEADER = "x-lawstack-auth-email";
export const MIDDLEWARE_AUTH_SIG_HEADER = "x-lawstack-auth-sig";

function middlewareAuthSigningKey(): string | null {
  const key =
    process.env.LAWSTACK_MIDDLEWARE_AUTH_SECRET?.trim() ||
    process.env.CRON_SECRET?.trim();
  return key || null;
}

function signMiddlewareAuthPayload(
  userId: string,
  email: string,
): string | null {
  const key = middlewareAuthSigningKey();
  if (!key) return null;
  return createHmac("sha256", key)
    .update(`${userId}\0${email}`)
    .digest("base64url");
}

function verifyMiddlewareAuthSignature(
  userId: string,
  email: string,
  sig: string,
): boolean {
  const expected = signMiddlewareAuthPayload(userId, email);
  if (!expected) return false;
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function forwardMiddlewareAuthHeaders(
  incoming: Headers,
  user: { id: string; email?: string | null } | null,
): Headers {
  const headers = new Headers(incoming);
  headers.delete(MIDDLEWARE_AUTH_USER_ID_HEADER);
  headers.delete(MIDDLEWARE_AUTH_EMAIL_HEADER);
  headers.delete(MIDDLEWARE_AUTH_SIG_HEADER);
  if (user?.id && user.email) {
    const sig = signMiddlewareAuthPayload(user.id, user.email);
    if (sig) {
      headers.set(MIDDLEWARE_AUTH_USER_ID_HEADER, user.id);
      headers.set(MIDDLEWARE_AUTH_EMAIL_HEADER, user.email);
      headers.set(MIDDLEWARE_AUTH_SIG_HEADER, sig);
    }
  }
  return headers;
}

export function readMiddlewareAuthHeaders(
  headers: Headers,
): { userId: string; email: string } | null {
  const userId = headers.get(MIDDLEWARE_AUTH_USER_ID_HEADER);
  const email = headers.get(MIDDLEWARE_AUTH_EMAIL_HEADER);
  const sig = headers.get(MIDDLEWARE_AUTH_SIG_HEADER);
  if (!userId || !email || !sig) return null;
  if (!verifyMiddlewareAuthSignature(userId, email, sig)) return null;
  return { userId, email };
}