import "server-only";

import { getEffectivePlatformEnv } from "@/lib/ai/platform-config";
import {
  isPlatformIntakeSttConfigured,
  isPlatformIntakeTtsConfigured,
} from "@/lib/client-intake/resolve-ai-provider";

export type PublicVoiceIntakeConfig = {
  phoneEnabled: boolean;
  phoneNumber: string | null;
  ttsAvailable: boolean;
  sttAvailable: boolean;
  webhookBaseConfigured: boolean;
};

export function getTwilioWebhookBaseUrlFromEnv(
  env: NodeJS.ProcessEnv,
): string | null {
  const raw =
    env.TWILIO_WEBHOOK_BASE_URL?.trim() ||
    env.NEXT_PUBLIC_SITE_URL?.trim() ||
    (env.VERCEL_URL ? `https://${env.VERCEL_URL}` : "");
  if (!raw) return null;
  return raw.replace(/\/$/, "");
}

export function getTwilioPhoneNumberFromEnv(
  env: NodeJS.ProcessEnv,
): string | null {
  const n = env.TWILIO_PHONE_NUMBER?.trim();
  return n || null;
}

export function isTwilioVoiceConfiguredFromEnv(env: NodeJS.ProcessEnv): boolean {
  return Boolean(
    env.TWILIO_ACCOUNT_SID?.trim() &&
      env.TWILIO_AUTH_TOKEN?.trim() &&
      getTwilioPhoneNumberFromEnv(env) &&
      getTwilioWebhookBaseUrlFromEnv(env),
  );
}

export async function getTwilioWebhookBaseUrl(): Promise<string | null> {
  const env = await getEffectivePlatformEnv();
  return getTwilioWebhookBaseUrlFromEnv(env);
}

export async function getTwilioPhoneNumber(): Promise<string | null> {
  const env = await getEffectivePlatformEnv();
  return getTwilioPhoneNumberFromEnv(env);
}

export async function isTwilioVoiceConfigured(): Promise<boolean> {
  const env = await getEffectivePlatformEnv();
  return isTwilioVoiceConfiguredFromEnv(env);
}

export async function twilioIntakeWebhookUrl(
  token: string,
): Promise<string | null> {
  const base = await getTwilioWebhookBaseUrl();
  if (!base) return null;
  return `${base}/api/twilio/voice/intake?token=${encodeURIComponent(token)}`;
}

export async function getPublicVoiceIntakeConfig(): Promise<PublicVoiceIntakeConfig> {
  const env = await getEffectivePlatformEnv();
  const phoneNumber = getTwilioPhoneNumberFromEnv(env);
  const webhookBaseConfigured = Boolean(getTwilioWebhookBaseUrlFromEnv(env));
  const [ttsAvailable, sttAvailable] = await Promise.all([
    isPlatformIntakeTtsConfigured(),
    isPlatformIntakeSttConfigured(),
  ]);
  return {
    phoneEnabled: isTwilioVoiceConfiguredFromEnv(env),
    phoneNumber,
    ttsAvailable,
    sttAvailable,
    webhookBaseConfigured,
  };
}