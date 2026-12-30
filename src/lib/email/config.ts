import "server-only";

import { getEffectivePlatformEnv } from "@/lib/ai/platform-config";

export const DEFAULT_EMAIL_FROM = "Lawstack <onboarding@resend.dev>";

export interface EmailConfigStatus {
  resendConfigured: boolean;
  emailFrom: string;
  usingDefaultFrom: boolean;
  replyTo: string | null;
  supabaseHookConfigured: boolean;
  siteUrl: string;
  webhookUrl: string;
}

export function getEmailSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) {
    return configured.replace(/\/$/, "");
  }
  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelUrl) {
    const normalized = vercelUrl.startsWith("http")
      ? vercelUrl
      : `https://${vercelUrl}`;
    return normalized.replace(/\/$/, "");
  }
  return "http://localhost:3000";
}

export async function getResendApiKey(): Promise<string | null> {
  const env = await getEffectivePlatformEnv();
  const key = env.RESEND_API_KEY?.trim();
  return key ? key : null;
}

export async function isResendConfigured(): Promise<boolean> {
  return (await getResendApiKey()) !== null;
}

export async function getEmailFromAddress(): Promise<string> {
  const env = await getEffectivePlatformEnv();
  const configured = env.EMAIL_FROM?.trim();
  return configured || DEFAULT_EMAIL_FROM;
}

export async function getEmailReplyToAddress(): Promise<string | null> {
  const env = await getEffectivePlatformEnv();
  const configured = env.EMAIL_REPLY_TO?.trim();
  return configured || null;
}

export async function getSupabaseAuthHookSecret(): Promise<string | null> {
  const env = await getEffectivePlatformEnv();
  const secret = env.SUPABASE_AUTH_HOOK_SECRET?.trim();
  return secret || null;
}

export async function getEmailConfigStatus(
  originOverride?: string,
): Promise<EmailConfigStatus> {
  const env = await getEffectivePlatformEnv();
  const siteUrl = (originOverride?.trim() || getEmailSiteUrl()).replace(/\/$/, "");
  const configuredFrom = env.EMAIL_FROM?.trim();
  return {
    resendConfigured: Boolean(env.RESEND_API_KEY?.trim()),
    emailFrom: configuredFrom || DEFAULT_EMAIL_FROM,
    usingDefaultFrom: !configuredFrom,
    replyTo: env.EMAIL_REPLY_TO?.trim() || null,
    supabaseHookConfigured: Boolean(env.SUPABASE_AUTH_HOOK_SECRET?.trim()),
    siteUrl,
    webhookUrl: `${siteUrl}/api/auth/send-email`,
  };
}