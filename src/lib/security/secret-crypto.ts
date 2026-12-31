import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";

const ENCRYPTED_PREFIX = "enc:v1:";
export const DISABLED_SECRET_SENTINEL = "enc:disabled:v1";
const KEY_DOMAIN = "lawstack:api-key-encryption:v1";
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;

function deriveKey(secret: string): Buffer {
  return createHash("sha256")
    .update(KEY_DOMAIN)
    .update("\0")
    .update(secret)
    .digest();
}

export function getEncryptionSecretCandidates(
  env: Record<string, string | undefined> = process.env,
): string[] {
  const raw = [
    env.API_KEY_ENCRYPTION_SECRET,
    env.SUPABASE_SERVICE_ROLE_KEY,
    env.SUPABASE_AUTH_HOOK_SECRET,
    env.DATABASE_URL,
  ];
  const unique: string[] = [];
  for (const item of raw) {
    const trimmed = item?.trim();
    if (trimmed && !unique.includes(trimmed)) {
      unique.push(trimmed);
    }
  }
  return unique;
}

export function isDedicatedEncryptionKeyConfigured(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return Boolean(env.API_KEY_ENCRYPTION_SECRET?.trim());
}

export function isEncryptedSecret(value: string | null | undefined): boolean {
  return typeof value === "string" && value.startsWith(ENCRYPTED_PREFIX);
}

export function isDisabledSecretSentinel(
  value: string | null | undefined,
): boolean {
  return typeof value === "string" && value.trim() === DISABLED_SECRET_SENTINEL;
}

/**
 * Encrypts a secret string at rest using AES-256-GCM.
 * Returns null for empty inputs and leaves already-encrypted values untouched.
 */
export function encryptSecret(
  plaintext: string | null | undefined,
  options?: { secrets?: string[] },
): string | null {
  const trimmed = plaintext?.trim();
  if (!trimmed) return null;
  if (isEncryptedSecret(trimmed)) return trimmed;

  const candidates = options?.secrets ?? getEncryptionSecretCandidates();
  if (candidates.length === 0) {
    return trimmed;
  }

  const key = deriveKey(candidates[0]);
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(trimmed, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return [
    ENCRYPTED_PREFIX.slice(0, -1),
    iv.toString("base64url"),
    tag.toString("base64url"),
    encrypted.toString("base64url"),
  ].join(":");
}

/**
 * Decrypts a secret produced by `encryptSecret`.
 * Legacy plaintext values (without the `enc:v1:` prefix) are returned as-is for
 * seamless backward compatibility.
 */
export function decryptSecret(
  stored: string | null | undefined,
  options?: { secrets?: string[] },
): string | null {
  const trimmed = stored?.trim();
  if (!trimmed) return null;
  if (isDisabledSecretSentinel(trimmed)) return null;
  if (!isEncryptedSecret(trimmed)) return trimmed;

  const payload = trimmed.slice(ENCRYPTED_PREFIX.length);
  const parts = payload.split(":");
  if (parts.length !== 3) return null;

  const [ivB64, tagB64, cipherB64] = parts;
  let iv: Buffer;
  let tag: Buffer;
  let ciphertext: Buffer;
  try {
    iv = Buffer.from(ivB64, "base64url");
    tag = Buffer.from(tagB64, "base64url");
    ciphertext = Buffer.from(cipherB64, "base64url");
  } catch {
    return null;
  }

  if (iv.length !== IV_BYTES || tag.length !== AUTH_TAG_BYTES) {
    return null;
  }

  const candidates = options?.secrets ?? getEncryptionSecretCandidates();
  for (const secret of candidates) {
    try {
      const key = deriveKey(secret);
      const decipher = createDecipheriv("aes-256-gcm", key, iv);
      decipher.setAuthTag(tag);
      const decrypted = Buffer.concat([
        decipher.update(ciphertext),
        decipher.final(),
      ]).toString("utf8");
      return decrypted.trim() || null;
    } catch {
      // Try next candidate secret for seamless key introduction/rotation.
    }
  }

  console.warn(
    "[secret-crypto] Failed to decrypt stored secret with available server secrets.",
  );
  return null;
}
