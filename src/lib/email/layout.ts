/**
 * Lawstack branded email design system.
 *
 * Uses table-based layouts and inline styles calibrated to Lawstack's exact
 * design tokens (warm paper #faf9f6, deep navy #132b56, legal blue #1d5fcc,
 * warm brass #b8862b, and hairline #e4e1d8) so emails render cleanly across
 * Gmail, Apple Mail, Outlook, Superhuman, and mobile clients.
 */

import { BRAND_COLORS } from "../brand/mark.ts";

export const BRAND_TOKENS = {
  paper: BRAND_COLORS.paper,
  surface: BRAND_COLORS.stone,
  card: BRAND_COLORS.white,
  navy950: BRAND_COLORS.navy,
  navy900: "#0b1d45",
  brand600: BRAND_COLORS.blue,
  brand200: "#cfe0fb",
  brand100: "#e6effd",
  brand50: "#f3f7fe",
  gold400: "#b8862b",
  gold50: "#fdf8ee",
  success500: "#15803d",
  success50: "#f0fdf4",
  ink700: "#3b4456",
  ink600: "#555d6e",
  ink500: "#6b7484",
  ink400: "#8a93a5",
  line: "#e4e1d8",
} as const;

const FONT_STACK =
  "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const MONO_STACK =
  "'Geist Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', monospace";

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** True when a numeric OTP / PIN should be shown (hides empty hook payloads). */
export function hasOtpCode(code?: string | null): boolean {
  const trimmed = code?.trim();
  return Boolean(trimmed);
}

/**
 * Allows static Go template tokens (e.g. {{ .ConfirmationURL }}) to pass
 * through unescaped when rendering static Supabase Dashboard templates.
 */
export function sanitizeHref(url: string): string {
  const trimmed = url.trim();
  if (/^\{\{\s*\.[A-Za-z0-9_]+\s*\}\}(?:\/[A-Za-z0-9._~:/?#[\]@!$&'()*+,;=%-]*)?$/.test(trimmed)) {
    return trimmed;
  }
  if (/^(https?:\/\/|mailto:|tel:)/i.test(trimmed)) {
    return escapeHtml(trimmed);
  }
  return "#";
}

export interface EmailLayoutOptions {
  /** Hidden inbox preview text */
  previewText: string;
  /** Pill label shown in the top-right of the masthead */
  badge: string;
  /** Small uppercase blue kicker above the headline */
  kicker: string;
  /** Main card headline (plain text; escaped automatically unless rawHeadline) */
  headline: string;
  /** Optional subtitle below the headline (plain text) */
  subheadline?: string;
  /** Pre-rendered HTML body blocks */
  bodyHtml: string;
  /** Optional small contextual note in the footer */
  footerNote?: string;
  /** Optional recipient email displayed subtly in footer */
  recipientEmail?: string;
  /** Base site URL for logo assets and footer links */
  siteUrl: string;
  /** Optional custom firm/org label shown next to Lawstack in the masthead */
  partnerLabel?: string;
}

export function renderEmailLayout(options: EmailLayoutOptions): string {
  const cleanSiteUrl = options.siteUrl.replace(/\/$/, "");
  const logoSrc = `${cleanSiteUrl}/brand/lawstack-mark.png`;
  const year = new Date().getFullYear();

  const partnerMarkup = options.partnerLabel
    ? `<span class="ls-muted" style="color:${BRAND_TOKENS.ink400};font-weight:400;padding:0 7px;">/</span><span class="ls-text" style="color:${BRAND_TOKENS.ink600};font-weight:500;font-size:13px;">${escapeHtml(options.partnerLabel)}</span>`
    : "";

  const subheadlineMarkup = options.subheadline
    ? `<p class="ls-text" style="margin:10px 0 0 0;font-family:${FONT_STACK};font-size:15px;line-height:1.6;color:${BRAND_TOKENS.ink600};">${escapeHtml(options.subheadline)}</p>`
    : "";

  const footerLines: string[] = [];
  if (options.footerNote) {
    footerLines.push(escapeHtml(options.footerNote));
  }
  if (options.recipientEmail) {
    footerLines.push(`Intended for ${escapeHtml(options.recipientEmail)}.`);
  }

  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <meta name="x-apple-disable-message-reformatting" />
  <meta name="format-detection" content="telephone=no, date=no, address=no, email=no" />
  <meta name="color-scheme" content="light dark" />
  <meta name="supported-color-schemes" content="light dark" />
  <title>${escapeHtml(options.headline)} — Lawstack</title>
  <style>
    :root {
      color-scheme: light dark;
      supported-color-schemes: light dark;
    }
    @media only screen and (max-width: 620px) {
      .ls-shell { padding: 20px 12px !important; }
      .ls-masthead { padding: 18px 22px !important; }
      .ls-body { padding: 26px 22px 28px 22px !important; }
      .ls-headline { font-size: 21px !important; }
      .ls-otp { font-size: 23px !important; letter-spacing: 0.14em !important; padding-left: 0.14em !important; }
      .ls-btn-wrap { width: 100% !important; }
      .ls-btn-cell { width: 100% !important; text-align: center !important; }
      .ls-btn { display: block !important; width: 100% !important; text-align: center !important; box-sizing: border-box !important; }
    }
    @media (prefers-color-scheme: dark) {
      .ls-canvas { background-color: #111318 !important; }
      .ls-card { background-color: #1a1d24 !important; border-color: #2c3240 !important; box-shadow: none !important; }
      .ls-masthead { background-color: #1a1d24 !important; border-bottom-color: #2c3240 !important; }
      .ls-logo-img { border: 1px solid rgba(255,255,255,0.14) !important; box-sizing: border-box !important; }
      .ls-body { background-color: #1a1d24 !important; }
      .ls-wordmark, .ls-headline, .ls-heading, .ls-otp, .ls-docket-val { color: #f3f5f8 !important; }
      .ls-text { color: #cfd5df !important; }
      .ls-muted { color: #9aa3b2 !important; }
      .ls-kicker, .ls-link { color: #7aa7ff !important; }
      .ls-badge { background-color: #1e2a42 !important; border-color: #2e436b !important; color: #8ab4ff !important; }
      .ls-surface { background-color: #232732 !important; border-color: #323846 !important; }
      .ls-step-num { background-color: #1e2a42 !important; border-color: #2e436b !important; color: #8ab4ff !important; }
      .ls-divider { border-top-color: #2c3240 !important; }
      .ls-btn-cell, .ls-btn { background-color: #2563eb !important; color: #ffffff !important; }
      .ls-callout-security { background-color: #2c2416 !important; border-left-color: #d4a03a !important; color: #f0d7a3 !important; }
      .ls-callout-info { background-color: #1a2438 !important; border-left-color: #60a5fa !important; color: #dbeafe !important; }
      .ls-callout-success { background-color: #15291e !important; border-left-color: #4ade80 !important; color: #bbf7d0 !important; }
    }
  </style>
</head>
<body class="ls-canvas" style="margin:0;padding:0;background-color:${BRAND_TOKENS.paper};color:${BRAND_TOKENS.navy950};font-family:${FONT_STACK};-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;">
  <!-- Inbox preview text -->
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:${BRAND_TOKENS.paper};">
    ${escapeHtml(options.previewText)}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;
  </div>

  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" class="ls-canvas" style="background-color:${BRAND_TOKENS.paper};width:100%;border-collapse:collapse;">
    <tr>
      <td align="center" class="ls-shell" style="padding:36px 16px 44px 16px;">
        <!--[if mso]>
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="580" align="center"><tr><td>
        <![endif]-->
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" class="ls-card" style="max-width:580px;margin:0 auto;border-collapse:separate;background-color:${BRAND_TOKENS.card};border:1px solid ${BRAND_TOKENS.line};border-radius:20px;overflow:hidden;box-shadow:0 2px 4px rgba(19,43,86,0.03),0 18px 40px -14px rgba(19,43,86,0.09);">
          <!-- Top Brand Accent Rule -->
          <tr>
            <td style="height:3px;line-height:3px;font-size:0;background-color:${BRAND_TOKENS.brand600};">&nbsp;</td>
          </tr>

          <!-- Editorial Masthead (light-surface tokens invert cleanly in Gmail iOS/Android dark mode) -->
          <tr>
            <td class="ls-masthead" style="background-color:${BRAND_TOKENS.card};border-bottom:1px solid ${BRAND_TOKENS.line};padding:20px 36px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                <tr>
                  <td align="left" valign="middle">
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td valign="middle" style="padding-right:11px;">
                          <a href="${sanitizeHref(cleanSiteUrl)}" style="text-decoration:none;display:inline-block;">
                            <img src="${sanitizeHref(logoSrc)}" alt="Lawstack" width="32" height="32" class="ls-logo-img" style="display:block;width:32px;height:32px;border-radius:6px;border:0;" />
                          </a>
                        </td>
                        <td valign="middle">
                          <a href="${sanitizeHref(cleanSiteUrl)}" class="ls-wordmark" style="text-decoration:none;font-family:${FONT_STACK};font-size:17px;font-weight:600;letter-spacing:-0.027em;color:${BRAND_TOKENS.navy950};line-height:1;">Lawstack${partnerMarkup}</a>
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td align="right" valign="middle">
                    <span class="ls-badge" style="display:inline-block;padding:5px 11px;border-radius:999px;background-color:${BRAND_TOKENS.brand50};border:1px solid ${BRAND_TOKENS.brand200};font-family:${FONT_STACK};font-size:10px;font-weight:700;letter-spacing:0.09em;text-transform:uppercase;color:${BRAND_TOKENS.brand600};white-space:nowrap;">${escapeHtml(options.badge)}</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Document Content -->
          <tr>
            <td class="ls-body" style="padding:32px 36px 34px 36px;background-color:${BRAND_TOKENS.card};">
              <p class="ls-kicker" style="margin:0 0 10px 0;font-family:${FONT_STACK};font-size:11px;font-weight:700;letter-spacing:0.09em;text-transform:uppercase;color:${BRAND_TOKENS.brand600};">
                ${escapeHtml(options.kicker)}
              </p>
              <h1 class="ls-headline" style="margin:0;font-family:${FONT_STACK};font-size:24px;font-weight:600;line-height:1.24;letter-spacing:-0.025em;color:${BRAND_TOKENS.navy950};">
                ${escapeHtml(options.headline)}
              </h1>
              ${subheadlineMarkup}

              <div style="margin-top:24px;">
                ${options.bodyHtml}
              </div>
            </td>
          </tr>
        </table>

        <!-- Architectural Footer -->
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:580px;margin:22px auto 0 auto;">
          <tr>
            <td align="center" style="padding:0 16px;">
              <p class="ls-wordmark" style="margin:0;font-family:${FONT_STACK};font-size:12.5px;font-weight:600;color:${BRAND_TOKENS.navy950};letter-spacing:-0.01em;">
                Lawstack <span style="color:${BRAND_TOKENS.gold400};padding:0 5px;">&middot;</span> <span class="ls-muted" style="font-weight:500;color:${BRAND_TOKENS.ink500};">Facts first. Filings that hold up.</span>
              </p>
              <p class="ls-muted" style="margin:8px 0 0 0;font-family:${FONT_STACK};font-size:12px;color:${BRAND_TOKENS.ink500};">
                <a href="${sanitizeHref(`${cleanSiteUrl}/dashboard`)}" class="ls-text" style="color:${BRAND_TOKENS.ink600};text-decoration:none;font-weight:500;">Workspace</a>
                <span class="ls-muted" style="color:${BRAND_TOKENS.ink400};padding:0 8px;">&middot;</span>
                <a href="${sanitizeHref(`${cleanSiteUrl}/login`)}" class="ls-text" style="color:${BRAND_TOKENS.ink600};text-decoration:none;font-weight:500;">Sign in</a>
                <span class="ls-muted" style="color:${BRAND_TOKENS.ink400};padding:0 8px;">&middot;</span>
                <span class="ls-muted" style="color:${BRAND_TOKENS.ink400};">&copy; ${year} Lawstack</span>
              </p>
              ${
                footerLines.length > 0
                  ? `<p class="ls-muted" style="margin:12px 0 0 0;font-family:${FONT_STACK};font-size:11.5px;line-height:1.55;color:${BRAND_TOKENS.ink400};">${footerLines.join(" ")}</p>`
                  : ""
              }
            </td>
          </tr>
        </table>
        <!--[if mso]>
        </td></tr></table>
        <![endif]-->
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function renderParagraph(text: string, marginBottom = 16): string {
  return `<p class="ls-text" style="margin:0 0 ${marginBottom}px 0;font-family:${FONT_STACK};font-size:15px;line-height:1.65;color:${BRAND_TOKENS.ink700};">${escapeHtml(text)}</p>`;
}

export function renderPrimaryButton(
  label: string,
  href: string,
  tone: "navy" | "brand" = "brand",
): string {
  // Always use a mid-luminance brand blue so Gmail iOS/Android dark mode
  // inverts both button background and foreground cleanly with high contrast
  // (very dark navy #132b56 risks dark-on-dark inversion in Gmail mobile).
  void tone;
  const bg = BRAND_TOKENS.brand600;
  const safeUrl = sanitizeHref(href);
  const safeLabel = escapeHtml(label);

  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" class="ls-btn-wrap" style="margin:24px 0 22px 0;">
    <tr>
      <td align="center" class="ls-btn-cell" style="border-radius:12px;background-color:${bg};">
        <!--[if mso]>
        <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${safeUrl}" style="height:46px;v-text-anchor:middle;width:240px;" arcsize="26%" stroke="f" fillcolor="${bg}">
          <w:anchorlock/>
          <center style="color:#ffffff;font-family:sans-serif;font-size:14px;font-weight:bold;">${safeLabel}</center>
        </v:roundrect>
        <![endif]-->
        <!--[if !mso]><!-->
        <a href="${safeUrl}" class="ls-btn" style="display:inline-block;padding:13px 26px;border-radius:12px;background-color:${bg};color:#ffffff;font-family:${FONT_STACK};font-size:14.5px;font-weight:600;line-height:1.2;text-decoration:none;letter-spacing:-0.01em;box-shadow:0 2px 6px rgba(19,43,86,0.14);">${safeLabel}&nbsp;&nbsp;&rarr;</a>
        <!--<![endif]-->
      </td>
    </tr>
  </table>`;
}

export function renderOtpCodeCard(
  code: string,
  label = "One-time verification code",
  caption?: string,
): string {
  const cleanCode = escapeHtml(code.trim());
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" class="ls-surface" style="margin:20px 0;background-color:${BRAND_TOKENS.surface};border:1px solid ${BRAND_TOKENS.line};border-radius:14px;">
    <tr>
      <td align="center" style="padding:20px 16px 18px 16px;">
        <p class="ls-muted" style="margin:0 0 10px 0;font-family:${FONT_STACK};font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${BRAND_TOKENS.ink500};">${escapeHtml(label)}</p>
        <p style="margin:0;line-height:1.25;"><span class="ls-otp" style="display:inline-block;font-family:${MONO_STACK};font-size:28px;font-weight:700;letter-spacing:0.18em;padding-left:0.18em;color:${BRAND_TOKENS.navy950};white-space:nowrap;font-variant-numeric:tabular-nums;-webkit-user-select:all;user-select:all;">${cleanCode}</span></p>
        ${
          caption
            ? `<p class="ls-muted" style="margin:10px 0 0 0;font-family:${FONT_STACK};font-size:12.5px;line-height:1.5;color:${BRAND_TOKENS.ink500};">${escapeHtml(caption)}</p>`
            : ""
        }
      </td>
    </tr>
  </table>`;
}

export interface DocketRow {
  label: string;
  value: string;
  mono?: boolean;
}

export function renderDocketSummaryCard(
  title: string,
  rows: DocketRow[],
): string {
  const rowsHtml = rows
    .map((row, idx) => {
      const borderTop = idx === 0 ? "" : `border-top:1px solid ${BRAND_TOKENS.line};`;
      const dividerClass = idx === 0 ? "" : "ls-divider";
      const font = row.mono ? MONO_STACK : FONT_STACK;
      return `<tr>
        <td valign="top" class="ls-muted ${dividerClass}" style="${borderTop}padding:10px 0;width:36%;font-family:${FONT_STACK};font-size:12px;font-weight:600;color:${BRAND_TOKENS.ink500};">
          ${escapeHtml(row.label)}
        </td>
        <td valign="top" align="right" class="ls-docket-val ${dividerClass}" style="${borderTop}padding:10px 0 10px 12px;font-family:${font};font-size:13.5px;font-weight:600;color:${BRAND_TOKENS.navy950};word-break:break-word;">
          ${escapeHtml(row.value)}
        </td>
      </tr>`;
    })
    .join("");

  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" class="ls-surface" style="margin:20px 0;background-color:${BRAND_TOKENS.surface};border:1px solid ${BRAND_TOKENS.line};border-radius:14px;">
    <tr>
      <td style="padding:18px 22px 14px 22px;">
        <p class="ls-muted" style="margin:0 0 10px 0;font-family:${FONT_STACK};font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${BRAND_TOKENS.ink500};">
          ${escapeHtml(title)}
        </p>
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;">
          ${rowsHtml}
        </table>
      </td>
    </tr>
  </table>`;
}

export interface EmailStep {
  title: string;
  description: string;
}

export function renderStepList(steps: EmailStep[]): string {
  const items = steps
    .map((step, index) => {
      const num = String(index + 1).padStart(2, "0");
      const paddingBottom = index === steps.length - 1 ? 0 : 14;
      return `<tr>
        <td valign="top" width="34" style="padding:0 12px ${paddingBottom}px 0;">
          <span class="ls-step-num" style="display:inline-block;width:26px;height:26px;line-height:24px;text-align:center;border-radius:8px;background-color:${BRAND_TOKENS.brand50};border:1px solid ${BRAND_TOKENS.brand200};color:${BRAND_TOKENS.brand600};font-family:${MONO_STACK};font-size:11px;font-weight:700;box-sizing:border-box;">
            ${num}
          </span>
        </td>
        <td valign="top" style="padding:1px 0 ${paddingBottom}px 0;">
          <p class="ls-heading" style="margin:0;font-family:${FONT_STACK};font-size:14px;font-weight:700;color:${BRAND_TOKENS.navy950};line-height:1.35;">
            ${escapeHtml(step.title)}
          </p>
          <p class="ls-text" style="margin:3px 0 0 0;font-family:${FONT_STACK};font-size:13.5px;line-height:1.5;color:${BRAND_TOKENS.ink600};">
            ${escapeHtml(step.description)}
          </p>
        </td>
      </tr>`;
    })
    .join("");

  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" class="ls-surface" style="margin:20px 0;background-color:${BRAND_TOKENS.paper};border:1px solid ${BRAND_TOKENS.line};border-radius:14px;">
    <tr>
      <td style="padding:18px 20px;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;">
          ${items}
        </table>
      </td>
    </tr>
  </table>`;
}

export function renderCalloutBanner(
  text: string,
  variant: "security" | "info" | "success" = "security",
): string {
  const styles = {
    security: {
      cls: "ls-callout-security",
      bg: BRAND_TOKENS.gold50,
      accent: BRAND_TOKENS.gold400,
      color: "#6b4d14",
    },
    info: {
      cls: "ls-callout-info",
      bg: BRAND_TOKENS.brand50,
      accent: BRAND_TOKENS.brand600,
      color: BRAND_TOKENS.navy950,
    },
    success: {
      cls: "ls-callout-success",
      bg: BRAND_TOKENS.success50,
      accent: BRAND_TOKENS.success500,
      color: "#14532d",
    },
  }[variant];

  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" class="${styles.cls}" style="margin:20px 0 0 0;background-color:${styles.bg};border-left:3px solid ${styles.accent};border-radius:10px;">
    <tr>
      <td class="${styles.cls}" style="padding:13px 16px;font-family:${FONT_STACK};font-size:13px;line-height:1.55;color:${styles.color};">
        ${escapeHtml(text)}
      </td>
    </tr>
  </table>`;
}

export function renderFallbackLink(
  url: string,
  label = "Button not working? Paste this secure link into your browser:",
): string {
  const safeUrl = sanitizeHref(url);
  return `<div class="ls-divider" style="margin-top:22px;padding-top:18px;border-top:1px solid ${BRAND_TOKENS.line};">
    <p class="ls-muted" style="margin:0 0 6px 0;font-family:${FONT_STACK};font-size:12px;color:${BRAND_TOKENS.ink500};">
      ${escapeHtml(label)}
    </p>
    <p class="ls-surface ls-text" style="margin:0;padding:10px 12px;background-color:${BRAND_TOKENS.paper};border:1px solid ${BRAND_TOKENS.line};border-radius:10px;font-family:${MONO_STACK};font-size:11.5px;line-height:1.5;color:${BRAND_TOKENS.ink600};word-break:break-all;">
      <a href="${safeUrl}" class="ls-link" style="color:${BRAND_TOKENS.brand600};text-decoration:none;">${escapeHtml(url)}</a>
    </p>
  </div>`;
}

/** Pull-quote style block for @mentions and review comments (escaped). */
export function renderQuotedExcerpt(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return "";
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" class="ls-surface" style="margin:18px 0 0 0;background-color:${BRAND_TOKENS.paper};border:1px solid ${BRAND_TOKENS.line};border-left:3px solid ${BRAND_TOKENS.brand600};border-radius:12px;">
    <tr>
      <td class="ls-text" style="padding:14px 16px;font-family:${FONT_STACK};font-size:13.5px;line-height:1.55;color:${BRAND_TOKENS.ink700};white-space:pre-wrap;">
        ${escapeHtml(trimmed)}
      </td>
    </tr>
  </table>`;
}

export function renderBulletList(title: string, items: string[]): string {
  if (items.length === 0) return "";
  const lis = items
    .map(
      (item) =>
        `<li class="ls-text" style="margin:0 0 6px 0;font-family:${FONT_STACK};font-size:13.5px;line-height:1.5;color:${BRAND_TOKENS.ink700};">${escapeHtml(item)}</li>`,
    )
    .join("");
  return `<div class="ls-surface" style="margin:18px 0 0 0;padding:16px 20px;background-color:${BRAND_TOKENS.paper};border:1px solid ${BRAND_TOKENS.line};border-radius:14px;">
    <p class="ls-muted" style="margin:0 0 8px 0;font-family:${FONT_STACK};font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${BRAND_TOKENS.ink500};">
      ${escapeHtml(title)}
    </p>
    <ul style="margin:0;padding:0 0 0 18px;">
      ${lis}
    </ul>
  </div>`;
}
