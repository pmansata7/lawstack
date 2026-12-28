import { createHmac, timingSafeEqual } from "node:crypto";
import {
  middlewareAuthPayload,
  middlewareAuthSigningKey,
} from "./middleware-auth-constants.ts";

export function signMiddlewareAuthPayload(
  userId: string,
  email: string,
): string | null {
  const key = middlewareAuthSigningKey();
  if (!key) return null;
  return createHmac("sha256", key)
    .update(middlewareAuthPayload(userId, email))
    .digest("base64url");
}

export function verifyMiddlewareAuthSignature(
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