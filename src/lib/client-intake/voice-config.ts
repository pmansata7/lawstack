import "server-only";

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

export function getTwilioWebhookBaseUrl(): string | null {
  const raw =
    process.env.TWILIO_WEBHOOK_BASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "");
  if (!raw) return null;
  return raw.replace(/\/$/, "");
}

export function getTwilioPhoneNumber(): string | null {
  const n = process.env.TWILIO_PHONE_NUMBER?.trim();
  return n || null;
}

export function isTwilioVoiceConfigured(): boolean {
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID?.trim() &&
      process.env.TWILIO_AUTH_TOKEN?.trim() &&
      getTwilioPhoneNumber() &&
      getTwilioWebhookBaseUrl(),
  );
}

export function twilioIntakeWebhookUrl(token: string): string | null {
  const base = getTwilioWebhookBaseUrl();
  if (!base) return null;
  return `${base}/api/twilio/voice/intake?token=${encodeURIComponent(token)}`;
}

export async function getPublicVoiceIntakeConfig(): Promise<PublicVoiceIntakeConfig> {
  const phoneNumber = getTwilioPhoneNumber();
  const webhookBaseConfigured = Boolean(getTwilioWebhookBaseUrl());
  const [ttsAvailable, sttAvailable] = await Promise.all([
    isPlatformIntakeTtsConfigured(),
    isPlatformIntakeSttConfigured(),
  ]);
  return {
    phoneEnabled: isTwilioVoiceConfigured(),
    phoneNumber,
    ttsAvailable,
    sttAvailable,
    webhookBaseConfigured,
  };
}