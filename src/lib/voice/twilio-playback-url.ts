import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { getEffectivePlatformEnv } from "@/lib/ai/platform-config";
import { getTwilioWebhookBaseUrlFromEnv } from "@/lib/client-intake/voice-config";
const PLAYBACK_TTL_MS = 10 * 60 * 1000;
const MAX_PLAYBACK_CHARS = 1_500;

async function twilioSigningSecret(): Promise<string | null> {
  const env = await getEffectivePlatformEnv();
  return env.TWILIO_AUTH_TOKEN?.trim() || null;
}

export async function canSignTwilioVoicePlaybackUrls(): Promise<boolean> {
  const env = await getEffectivePlatformEnv();
  return Boolean(
    getTwilioWebhookBaseUrlFromEnv(env) && env.TWILIO_AUTH_TOKEN?.trim(),
  );
}

function signPayload(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export async function buildTwilioVoicePlaybackUrl(
  text: string,
): Promise<string | null> {
  const env = await getEffectivePlatformEnv();
  const base = getTwilioWebhookBaseUrlFromEnv(env);
  const secret = env.TWILIO_AUTH_TOKEN?.trim() || null;
  const trimmed = text.replace(/\s+/g, " ").trim();
  if (!base || !secret || !trimmed) {
    return null;
  }

  const spoken = trimmed.slice(0, MAX_PLAYBACK_CHARS);
  const exp = String(Date.now() + PLAYBACK_TTL_MS);
  const encoded = Buffer.from(spoken, "utf8").toString("base64url");
  const sig = signPayload(`${exp}\0${encoded}`, secret);
  const qs = new URLSearchParams({ e: exp, t: encoded, s: sig });
  return `${base}/api/twilio/voice/playback?${qs.toString()}`;
}

export async function verifyTwilioVoicePlaybackQuery(
  params: URLSearchParams,
): Promise<string | null> {
  const secret = await twilioSigningSecret();
  const exp = params.get("e");
  const encoded = params.get("t");
  const sig = params.get("s");
  if (!secret || !exp || !encoded || !sig) return null;

  const expMs = Number(exp);
  if (!Number.isFinite(expMs) || expMs < Date.now()) return null;

  const expected = signPayload(`${exp}\0${encoded}`, secret);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    return Buffer.from(encoded, "base64url").toString("utf8").trim() || null;
  } catch {
    return null;
  }
}