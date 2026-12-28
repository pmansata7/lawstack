/** Set by `updateSession` after a successful `getUser()`; stripped and re-set each request. */
export const MIDDLEWARE_AUTH_USER_ID_HEADER = "x-lawstack-auth-user-id";
export const MIDDLEWARE_AUTH_EMAIL_HEADER = "x-lawstack-auth-email";

export function forwardMiddlewareAuthHeaders(
  incoming: Headers,
  user: { id: string; email?: string | null } | null,
): Headers {
  const headers = new Headers(incoming);
  headers.delete(MIDDLEWARE_AUTH_USER_ID_HEADER);
  headers.delete(MIDDLEWARE_AUTH_EMAIL_HEADER);
  if (user?.id && user.email) {
    headers.set(MIDDLEWARE_AUTH_USER_ID_HEADER, user.id);
    headers.set(MIDDLEWARE_AUTH_EMAIL_HEADER, user.email);
  }
  return headers;
}

export function readMiddlewareAuthHeaders(
  headers: Headers,
): { userId: string; email: string } | null {
  const userId = headers.get(MIDDLEWARE_AUTH_USER_ID_HEADER);
  const email = headers.get(MIDDLEWARE_AUTH_EMAIL_HEADER);
  if (!userId || !email) return null;
  return { userId, email };
}