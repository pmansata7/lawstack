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

const textEncoder = new TextEncoder();
let cachedHmacKey: { rawKey: string; cryptoKey: Promise<CryptoKey> } | null =
  null;

function getEdgeHmacCryptoKey(
  subtle: SubtleCrypto,
  rawKey: string,
): Promise<CryptoKey> {
  if (cachedHmacKey?.rawKey === rawKey) {
    return cachedHmacKey.cryptoKey;
  }
  const cryptoKey = subtle
    .importKey(
      "raw",
      textEncoder.encode(rawKey),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    )
    .catch((error) => {
      if (cachedHmacKey?.rawKey === rawKey) {
        cachedHmacKey = null;
      }
      throw error;
    });
  cachedHmacKey = { rawKey, cryptoKey };
  return cryptoKey;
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

  const cryptoKey = await getEdgeHmacCryptoKey(subtle, key);
  const signature = await subtle.sign(
    "HMAC",
    cryptoKey,
    textEncoder.encode(middlewareAuthPayload(userId, email)),
  );
  return bytesToBase64Url(new Uint8Array(signature));
}