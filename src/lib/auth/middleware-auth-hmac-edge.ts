import {
  middlewareAuthPayload,
  middlewareAuthSigningKey,
} from "./middleware-auth-constants.ts";

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Edge-safe HMAC signing (Web Crypto). Must match `middleware-auth-hmac-node`. */
export async function signMiddlewareAuthPayloadAsync(
  userId: string,
  email: string,
): Promise<string | null> {
  const key = middlewareAuthSigningKey();
  if (!key) return null;
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return null;

  const enc = new TextEncoder();
  const cryptoKey = await subtle.importKey(
    "raw",
    enc.encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await subtle.sign(
    "HMAC",
    cryptoKey,
    enc.encode(middlewareAuthPayload(userId, email)),
  );
  return bytesToBase64Url(new Uint8Array(signature));
}