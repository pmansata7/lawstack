import { createHmac, timingSafeEqual } from "node:crypto";
import {
  renderConfirmSignupEmail,
  renderEmailChangeEmail,
  renderInviteUserEmail,
  renderMagicLinkEmail,
  renderReauthenticationEmail,
  renderResetPasswordEmail,
  type RenderedEmail,
} from "./templates.ts";
import {
  renderCalloutBanner,
  renderEmailLayout,
  renderParagraph,
  renderPrimaryButton,
} from "./layout.ts";

export interface SupabaseAuthHookPayload {
  user: {
    id?: string;
    email: string;
    new_email?: string;
    user_metadata?: Record<string, unknown>;
  };
  email_data: {
    token: string;
    token_hash: string;
    redirect_to?: string;
    email_action_type: string;
    site_url?: string;
    token_new?: string;
    token_hash_new?: string;
  };
}

export interface StandardWebhookHeaders {
  webhookId: string | null;
  webhookTimestamp: string | null;
  webhookSignature: string | null;
}

export interface PreparedAuthEmail {
  to: string;
  email: RenderedEmail;
  actionType: string;
}

const DEFAULT_TOLERANCE_SECONDS = 300;

export function decodeWebhookSecret(secret: string): Buffer {
  const trimmed = secret.trim();
  const withoutVersion = trimmed.startsWith("v1,") ? trimmed.slice(3) : trimmed;
  const base64Key = withoutVersion.startsWith("whsec_")
    ? withoutVersion.slice(6)
    : withoutVersion;
  return Buffer.from(base64Key, "base64");
}

/**
 * Verifies a Standard Webhooks HMAC-SHA256 signature as sent by Supabase Auth
 * Send Email Hooks (`webhook-id`, `webhook-timestamp`, `webhook-signature`).
 */
export function verifyStandardWebhookSignature(
  rawBody: string,
  headers: StandardWebhookHeaders,
  secret: string,
  options?: { nowMs?: number; toleranceSeconds?: number },
): { valid: true } | { valid: false; reason: string } {
  const { webhookId, webhookTimestamp, webhookSignature } = headers;
  if (!webhookId || !webhookTimestamp || !webhookSignature) {
    return { valid: false, reason: "Missing Standard Webhooks headers." };
  }

  const timestampSec = Number(webhookTimestamp);
  if (!Number.isFinite(timestampSec)) {
    return { valid: false, reason: "Invalid webhook-timestamp header." };
  }

  const nowSec = Math.floor((options?.nowMs ?? Date.now()) / 1000);
  const tolerance = options?.toleranceSeconds ?? DEFAULT_TOLERANCE_SECONDS;
  if (Math.abs(nowSec - timestampSec) > tolerance) {
    return { valid: false, reason: "Webhook timestamp outside allowed window." };
  }

  const key = decodeWebhookSecret(secret);
  if (key.length === 0) {
    return { valid: false, reason: "Invalid webhook secret." };
  }

  const signedPayload = `${webhookId}.${webhookTimestamp}.${rawBody}`;
  const expectedSig = createHmac("sha256", key)
    .update(signedPayload, "utf8")
    .digest("base64");
  const expectedBuf = Buffer.from(expectedSig, "utf8");

  const candidates = webhookSignature.trim().split(/\s+/);
  for (const candidate of candidates) {
    const [version, providedSig] = candidate.split(",", 2);
    if (version !== "v1" || !providedSig) continue;
    const providedBuf = Buffer.from(providedSig, "utf8");
    if (
      providedBuf.length === expectedBuf.length &&
      timingSafeEqual(providedBuf, expectedBuf)
    ) {
      return { valid: true };
    }
  }

  return { valid: false, reason: "Webhook signature mismatch." };
}

function normalizeNextPath(
  redirectTo: string | undefined,
  actionType: string,
): string {
  const defaultNext =
    actionType === "recovery" ? "/auth/update-password" : "/dashboard";

  if (!redirectTo?.trim()) {
    return defaultNext;
  }

  const raw = redirectTo.trim();
  const pickSafe = (candidate: string | null): string | null => {
    if (!candidate) return null;
    if (!candidate.startsWith("/") || candidate.startsWith("//")) return null;
    if (candidate === "/auth/callback" || candidate.startsWith("/auth/callback?")) {
      return null;
    }
    return candidate;
  };

  if (raw.startsWith("/")) {
    return pickSafe(raw) ?? defaultNext;
  }

  try {
    const parsed = new URL(raw);
    if (parsed.pathname === "/auth/callback") {
      return pickSafe(parsed.searchParams.get("next")) ?? defaultNext;
    }
    return pickSafe(`${parsed.pathname}${parsed.search}`) ?? defaultNext;
  } catch {
    return defaultNext;
  }
}

function resolveSiteOrigin(
  configuredSiteUrl: string,
  payloadSiteUrl?: string,
): string {
  const cleanConfigured = configuredSiteUrl.trim().replace(/\/$/, "");
  if (cleanConfigured && !cleanConfigured.includes("localhost")) {
    return cleanConfigured;
  }
  const cleanPayload = payloadSiteUrl?.trim().replace(/\/$/, "");
  if (cleanPayload && /^https?:\/\//i.test(cleanPayload)) {
    return cleanPayload;
  }
  return cleanConfigured || "http://localhost:3000";
}

/**
 * Builds a clean Lawstack `/auth/callback` verification link using Supabase's
 * `token_hash` and `type` so users click a first-party Lawstack URL.
 */
export function buildSupabaseAuthActionUrl(params: {
  siteUrl: string;
  tokenHash: string;
  actionType: string;
  redirectTo?: string;
}): string {
  const origin = params.siteUrl.replace(/\/$/, "");
  const callbackUrl = new URL("/auth/callback", `${origin}/`);
  callbackUrl.searchParams.set("token_hash", params.tokenHash);
  callbackUrl.searchParams.set("type", params.actionType);

  const next = normalizeNextPath(params.redirectTo, params.actionType);
  const defaultNext =
    params.actionType === "recovery" ? "/auth/update-password" : "/dashboard";
  if (next !== defaultNext) {
    callbackUrl.searchParams.set("next", next);
  }

  return callbackUrl.toString();
}

function readMetadataString(
  metadata: Record<string, unknown> | undefined,
  key: string,
): string | null {
  const value = metadata?.[key];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function renderSecurityNotificationEmail(params: {
  actionType: string;
  recipientEmail: string;
  siteUrl: string;
}): RenderedEmail {
  const cleanSiteUrl = params.siteUrl.replace(/\/$/, "");
  const labelMap: Record<string, { subject: string; headline: string; body: string }> = {
    password_changed_notification: {
      subject: "Your Lawstack password was changed",
      headline: "Your password was updated",
      body: "This is a confirmation that the password on your Lawstack account was recently changed.",
    },
    email_changed_notification: {
      subject: "Your Lawstack email address was changed",
      headline: "Your sign-in email was updated",
      body: "This is a confirmation that the email address associated with your Lawstack account was updated.",
    },
    phone_changed_notification: {
      subject: "Your Lawstack phone number was changed",
      headline: "Your phone number was updated",
      body: "This is a confirmation that the phone number on your Lawstack account was updated.",
    },
    mfa_factor_enrolled_notification: {
      subject: "Multi-factor authentication enabled on Lawstack",
      headline: "Multi-factor authentication enabled",
      body: "A new multi-factor authentication method was enrolled on your Lawstack account.",
    },
    mfa_factor_unenrolled_notification: {
      subject: "Multi-factor authentication updated on Lawstack",
      headline: "Multi-factor authentication removed",
      body: "A multi-factor authentication method was removed from your Lawstack account.",
    },
  };

  const info = labelMap[params.actionType] ?? {
    subject: "Security notice for your Lawstack account",
    headline: "Account security update",
    body: "A security-related update was made to your Lawstack account.",
  };

  const html = renderEmailLayout({
    previewText: info.body,
    badge: "Security Notice",
    kicker: "Account Activity",
    headline: info.headline,
    bodyHtml: [
      renderParagraph(info.body),
      renderPrimaryButton("Review account settings", `${cleanSiteUrl}/login`, "navy"),
      renderCalloutBanner(
        "If you did not make this change, reset your password immediately and contact your workspace administrator.",
        "security",
      ),
    ].join(""),
    footerNote: "Automated security alert from Lawstack.",
    recipientEmail: params.recipientEmail,
    siteUrl: cleanSiteUrl,
  });

  const text = `${info.subject}\n\n${info.body}\n\nIf you did not make this change, reset your password immediately at ${cleanSiteUrl}/forgot-password.\n\nLawstack · Facts first. Filings that hold up.`;

  return {
    subject: info.subject,
    previewText: info.body,
    html,
    text,
  };
}

/**
 * Converts a Supabase Send Email Hook payload into one or more branded emails
 * ready for Resend delivery (supports dual-email Secure Email Change).
 */
export function buildEmailsForSupabaseAuthHook(
  payload: SupabaseAuthHookPayload,
  configuredSiteUrl: string,
): PreparedAuthEmail[] {
  const { user, email_data: data } = payload;
  const actionType = data.email_action_type;
  const siteUrl = resolveSiteOrigin(configuredSiteUrl, data.site_url);
  const fullName = readMetadataString(user.user_metadata, "full_name");
  const orgName = readMetadataString(user.user_metadata, "org_name");

  switch (actionType) {
    case "magiclink": {
      const actionUrl = buildSupabaseAuthActionUrl({
        siteUrl,
        tokenHash: data.token_hash,
        actionType: "magiclink",
        redirectTo: data.redirect_to,
      });
      return [
        {
          to: user.email,
          actionType,
          email: renderMagicLinkEmail({
            actionUrl,
            otpCode: data.token || undefined,
            recipientEmail: user.email,
            siteUrl,
          }),
        },
      ];
    }

    case "signup": {
      const actionUrl = buildSupabaseAuthActionUrl({
        siteUrl,
        tokenHash: data.token_hash,
        actionType: "signup",
        redirectTo: data.redirect_to,
      });
      return [
        {
          to: user.email,
          actionType,
          email: renderConfirmSignupEmail({
            actionUrl,
            otpCode: data.token || undefined,
            fullName,
            orgName,
            recipientEmail: user.email,
            siteUrl,
          }),
        },
      ];
    }

    case "recovery": {
      const actionUrl = buildSupabaseAuthActionUrl({
        siteUrl,
        tokenHash: data.token_hash,
        actionType: "recovery",
        redirectTo: data.redirect_to,
      });
      return [
        {
          to: user.email,
          actionType,
          email: renderResetPasswordEmail({
            actionUrl,
            otpCode: data.token || undefined,
            recipientEmail: user.email,
            siteUrl,
          }),
        },
      ];
    }

    case "invite": {
      const actionUrl = buildSupabaseAuthActionUrl({
        siteUrl,
        tokenHash: data.token_hash,
        actionType: "invite",
        redirectTo: data.redirect_to,
      });
      return [
        {
          to: user.email,
          actionType,
          email: renderInviteUserEmail({
            actionUrl,
            orgName,
            recipientEmail: user.email,
            siteUrl,
          }),
        },
      ];
    }

    case "email_change": {
      const results: PreparedAuthEmail[] = [];
      // Supabase Secure Email Change sends dual tokens:
      // - current email verifies with token_hash_new + token
      // - new email verifies with token_hash + token_new
      if (data.token_hash_new && user.email && user.new_email) {
        const currentUrl = buildSupabaseAuthActionUrl({
          siteUrl,
          tokenHash: data.token_hash_new,
          actionType: "email_change",
          redirectTo: data.redirect_to,
        });
        results.push({
          to: user.email,
          actionType,
          email: renderEmailChangeEmail({
            actionUrl: currentUrl,
            otpCode: data.token || undefined,
            currentEmail: user.email,
            newEmail: user.new_email,
            recipientEmail: user.email,
            siteUrl,
          }),
        });

        const newUrl = buildSupabaseAuthActionUrl({
          siteUrl,
          tokenHash: data.token_hash,
          actionType: "email_change",
          redirectTo: data.redirect_to,
        });
        results.push({
          to: user.new_email,
          actionType,
          email: renderEmailChangeEmail({
            actionUrl: newUrl,
            otpCode: data.token_new || undefined,
            currentEmail: user.email,
            newEmail: user.new_email,
            recipientEmail: user.new_email,
            siteUrl,
          }),
        });
        return results;
      }

      const targetEmail = user.new_email || user.email;
      const actionUrl = buildSupabaseAuthActionUrl({
        siteUrl,
        tokenHash: data.token_hash,
        actionType: "email_change",
        redirectTo: data.redirect_to,
      });
      return [
        {
          to: targetEmail,
          actionType,
          email: renderEmailChangeEmail({
            actionUrl,
            otpCode: data.token || undefined,
            currentEmail: user.email,
            newEmail: user.new_email,
            recipientEmail: targetEmail,
            siteUrl,
          }),
        },
      ];
    }

    case "reauthentication": {
      return [
        {
          to: user.email,
          actionType,
          email: renderReauthenticationEmail({
            otpCode: data.token,
            recipientEmail: user.email,
            siteUrl,
          }),
        },
      ];
    }

    default: {
      return [
        {
          to: user.email,
          actionType,
          email: renderSecurityNotificationEmail({
            actionType,
            recipientEmail: user.email,
            siteUrl,
          }),
        },
      ];
    }
  }
}

export type SupabaseStaticTemplateKey =
  | "magic_link"
  | "confirmation"
  | "recovery"
  | "invite"
  | "email_change"
  | "reauthentication";

/**
 * Generates ready-to-paste Supabase Dashboard Go-template HTML for each auth
 * email (useful if someone configures Resend as Supabase Custom SMTP instead
 * of using the Send Email Hook).
 */
export function renderSupabaseStaticTemplate(
  key: SupabaseStaticTemplateKey,
  siteUrl: string,
): { subject: string; html: string } {
  const cleanSiteUrl = siteUrl.replace(/\/$/, "");

  switch (key) {
    case "magic_link": {
      const rendered = renderMagicLinkEmail({
        actionUrl: "{{ .ConfirmationURL }}",
        otpCode: "{{ .Token }}",
        recipientEmail: "{{ .Email }}",
        siteUrl: cleanSiteUrl,
      });
      return { subject: rendered.subject, html: rendered.html };
    }
    case "confirmation": {
      const rendered = renderConfirmSignupEmail({
        actionUrl: "{{ .ConfirmationURL }}",
        otpCode: "{{ .Token }}",
        recipientEmail: "{{ .Email }}",
        siteUrl: cleanSiteUrl,
      });
      return { subject: rendered.subject, html: rendered.html };
    }
    case "recovery": {
      const rendered = renderResetPasswordEmail({
        actionUrl: "{{ .ConfirmationURL }}",
        otpCode: "{{ .Token }}",
        recipientEmail: "{{ .Email }}",
        siteUrl: cleanSiteUrl,
      });
      return { subject: rendered.subject, html: rendered.html };
    }
    case "invite": {
      const rendered = renderInviteUserEmail({
        actionUrl: "{{ .ConfirmationURL }}",
        recipientEmail: "{{ .Email }}",
        siteUrl: cleanSiteUrl,
      });
      return { subject: rendered.subject, html: rendered.html };
    }
    case "email_change": {
      const rendered = renderEmailChangeEmail({
        actionUrl: "{{ .ConfirmationURL }}",
        otpCode: "{{ .Token }}",
        currentEmail: "{{ .Email }}",
        newEmail: "{{ .NewEmail }}",
        recipientEmail: "{{ .NewEmail }}",
        siteUrl: cleanSiteUrl,
      });
      return { subject: rendered.subject, html: rendered.html };
    }
    case "reauthentication": {
      const rendered = renderReauthenticationEmail({
        otpCode: "{{ .Token }}",
        recipientEmail: "{{ .Email }}",
        siteUrl: cleanSiteUrl,
      });
      return { subject: rendered.subject, html: rendered.html };
    }
  }
}
