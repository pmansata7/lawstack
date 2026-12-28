import {
  MIDDLEWARE_AUTH_EMAIL_HEADER,
  MIDDLEWARE_AUTH_SIG_HEADER,
  MIDDLEWARE_AUTH_USER_ID_HEADER,
} from "./middleware-auth-constants.ts";
import { signMiddlewareAuthPayloadAsync } from "./middleware-auth-hmac-edge.ts";

/** Strip trusted-auth headers (sync — safe inside Supabase `setAll`). */
export function stripMiddlewareAuthHeaders(incoming: Headers): Headers {
  const headers = new Headers(incoming);
  headers.delete(MIDDLEWARE_AUTH_USER_ID_HEADER);
  headers.delete(MIDDLEWARE_AUTH_EMAIL_HEADER);
  headers.delete(MIDDLEWARE_AUTH_SIG_HEADER);
  return headers;
}

/** Edge middleware only — no Node.js `crypto`. */
export async function forwardMiddlewareAuthHeaders(
  incoming: Headers,
  user: { id: string; email?: string | null } | null,
): Promise<Headers> {
  const headers = stripMiddlewareAuthHeaders(incoming);
  if (user?.id && user.email) {
    const sig = await signMiddlewareAuthPayloadAsync(user.id, user.email);
    if (sig) {
      headers.set(MIDDLEWARE_AUTH_USER_ID_HEADER, user.id);
      headers.set(MIDDLEWARE_AUTH_EMAIL_HEADER, user.email);
      headers.set(MIDDLEWARE_AUTH_SIG_HEADER, sig);
    }
  }
  return headers;
}