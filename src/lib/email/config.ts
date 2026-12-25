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

export function getResendApiKey(): string | null {
  const key = process.env.RESEND_API_KEY?.trim();
  return key ? key : null;
}

export function isResendConfigured(): boolean {
  return getResendApiKey() !== null;
}

export function getEmailFromAddress(): string {
  const configured = process.env.EMAIL_FROM?.trim();
  return configured || DEFAULT_EMAIL_FROM;
}

export function getEmailReplyToAddress(): string | null {
  const configured = process.env.EMAIL_REPLY_TO?.trim();
  return configured || null;
}

export function getSupabaseAuthHookSecret(): string | null {
  const secret = process.env.SUPABASE_AUTH_HOOK_SECRET?.trim();
  return secret || null;
}

export function getEmailConfigStatus(originOverride?: string): EmailConfigStatus {
  const siteUrl = (originOverride?.trim() || getEmailSiteUrl()).replace(/\/$/, "");
  const configuredFrom = process.env.EMAIL_FROM?.trim();
  return {
    resendConfigured: isResendConfigured(),
    emailFrom: configuredFrom || DEFAULT_EMAIL_FROM,
    usingDefaultFrom: !configuredFrom,
    replyTo: getEmailReplyToAddress(),
    supabaseHookConfigured: getSupabaseAuthHookSecret() !== null,
    siteUrl,
    webhookUrl: `${siteUrl}/api/auth/send-email`,
  };
}
