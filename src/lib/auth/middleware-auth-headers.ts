import {
  MIDDLEWARE_AUTH_EMAIL_HEADER,
  MIDDLEWARE_AUTH_SIG_HEADER,
  MIDDLEWARE_AUTH_USER_ID_HEADER,
} from "./middleware-auth-constants.ts";
import { verifyMiddlewareAuthSignature } from "./middleware-auth-hmac-node.ts";

export {
  MIDDLEWARE_AUTH_EMAIL_HEADER,
  MIDDLEWARE_AUTH_SIG_HEADER,
  MIDDLEWARE_AUTH_USER_ID_HEADER,
} from "./middleware-auth-constants.ts";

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