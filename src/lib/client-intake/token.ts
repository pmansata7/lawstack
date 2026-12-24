import { randomBytes } from "crypto";

/** URL-safe opaque token (~43 chars). */
export function generateClientIntakeToken(): string {
  return randomBytes(32).toString("base64url");
}