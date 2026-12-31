import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  BRAND_TOKENS,
  escapeHtml,
  sanitizeHref,
} from "../src/lib/email/layout.ts";
import {
  EMAIL_TEMPLATE_CATALOG,
  renderClientIntakeInviteEmail,
  renderPublicIntakeExpiryWarningEmail,
  renderPublicIntakeLinkEmail,
  renderDraftCommentMentionEmail,
  renderMagicLinkEmail,
  renderSecurityNoticeEmail,
  renderSampleEmail,
} from "../src/lib/email/templates.ts";
import { hasOtpCode } from "../src/lib/email/layout.ts";
import {
  buildEmailsForSupabaseAuthHook,
  buildSupabaseAuthActionUrl,
  decodeWebhookSecret,
  renderSupabaseStaticTemplate,
  verifyStandardWebhookSignature,
} from "../src/lib/email/supabase-hook.ts";
import {
  isValidOtpCode,
  normalizeOtpCode,
} from "../src/lib/auth/otp.ts";

describe("auth OTP code normalization", () => {
  it("strips spaces/formatting and validates 6- to 8-digit Supabase OTP codes", () => {
    assert.equal(normalizeOtpCode("2 7 2 7 2 1 4 1"), "27272141");
    assert.equal(normalizeOtpCode(" 482-916 "), "482916");
    assert.equal(normalizeOtpCode("1234567890"), "12345678");
    assert.equal(isValidOtpCode("2 7 2 7 2 1 4 1"), true);
    assert.equal(isValidOtpCode("482916"), true);
    assert.equal(isValidOtpCode("12345"), false);
    assert.equal(isValidOtpCode(""), false);
  });
});

function signWebhook(body, webhookId, timestampSec, secret) {
  const key = decodeWebhookSecret(secret);
  const sig = createHmac("sha256", key)
    .update(`${webhookId}.${timestampSec}.${body}`, "utf8")
    .digest("base64");
  return `v1,${sig}`;
}

describe("email layout helpers", () => {
  it("escapes HTML special characters cleanly", () => {
    assert.equal(
      escapeHtml('<script>alert("xss")</script> & \'test\''),
      "&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &amp; &#39;test&#39;",
    );
  });

  it("allows https, mailto, tel, and Supabase Go template URLs while rejecting javascript:", () => {
    assert.equal(
      sanitizeHref("https://lawstack.ai/auth/callback?a=1&b=2"),
      "https://lawstack.ai/auth/callback?a=1&amp;b=2",
    );
    assert.equal(
      sanitizeHref("{{ .ConfirmationURL }}"),
      "{{ .ConfirmationURL }}",
    );
    assert.equal(
      sanitizeHref("{{ .SiteURL }}/brand/lawstack-mark.png"),
      "{{ .SiteURL }}/brand/lawstack-mark.png",
    );
    assert.equal(sanitizeHref("javascript:alert(1)"), "#");
    assert.equal(sanitizeHref("data:text/html,evil"), "#");
  });
});

describe("branded Lawstack email templates", () => {
  it("renders all catalog templates with Lawstack branding, dark-mode safety, and plain-text fallbacks", () => {
    assert.equal(EMAIL_TEMPLATE_CATALOG.length, 14);

    for (const meta of EMAIL_TEMPLATE_CATALOG) {
      const rendered = renderSampleEmail(
        meta.id,
        "https://lawstack.ai",
        "partner@vancemercer.com",
      );

      assert.ok(rendered.subject.length > 5, `${meta.id} missing subject`);
      assert.ok(
        rendered.previewText.length > 5,
        `${meta.id} missing previewText`,
      );
      assert.ok(
        rendered.html.includes("Lawstack"),
        `${meta.id} HTML missing brand name`,
      );
      assert.ok(
        rendered.html.includes(BRAND_TOKENS.navy950),
        `${meta.id} HTML missing navy-950 token`,
      );
      assert.ok(
        rendered.html.includes(BRAND_TOKENS.paper),
        `${meta.id} HTML missing paper canvas token`,
      );
      assert.ok(
        rendered.html.includes("https://lawstack.ai/brand/lawstack-mark.png"),
        `${meta.id} HTML missing brand mark URL`,
      );
      assert.equal(
        rendered.html.includes("linear-gradient("),
        false,
        `${meta.id} HTML should avoid CSS linear-gradient dark-mode traps in Gmail mobile`,
      );
      assert.ok(
        rendered.html.includes('name="color-scheme" content="light dark"'),
        `${meta.id} HTML missing light/dark color-scheme meta`,
      );
      assert.ok(
        rendered.html.includes('name="format-detection" content="telephone=no'),
        `${meta.id} HTML missing iOS format-detection meta`,
      );
      assert.ok(
        rendered.text.includes("Lawstack"),
        `${meta.id} plain text missing brand footer`,
      );
    }
  });

  it("renders magic link email with full-width mobile CTA, crisp 8-digit OTP selection markup, and security notice", () => {
    const email = renderMagicLinkEmail({
      actionUrl: "https://lawstack.ai/auth/callback?token_hash=abc&type=magiclink",
      otpCode: "66188050",
      recipientEmail: "counsel@firm.com",
      siteUrl: "https://lawstack.ai",
    });

    assert.equal(email.subject, "Sign in to Lawstack");
    assert.ok(email.html.includes("Magic Link"));
    assert.ok(email.html.includes("ls-btn-wrap"));
    assert.ok(email.html.includes(">66188050</span>"));
    assert.ok(email.html.includes("user-select:all"));
    assert.ok(email.html.includes("One-time sign-in code"));
    assert.ok(
      email.html.includes(
        "https://lawstack.ai/auth/callback?token_hash=abc&amp;type=magiclink",
      ),
    );
    assert.ok(email.text.includes("66188050"));
  });

  it("omits OTP blocks when Supabase sends no token", () => {
    assert.equal(hasOtpCode(undefined), false);
    assert.equal(hasOtpCode(""), false);
    assert.equal(hasOtpCode("   "), false);
    const email = renderMagicLinkEmail({
      actionUrl: "https://lawstack.ai/auth/callback?token_hash=abc&type=magiclink",
      recipientEmail: "counsel@firm.com",
      siteUrl: "https://lawstack.ai",
    });
    assert.equal(email.html.includes("One-time sign-in code"), false);
    assert.equal(email.text.includes("One-time code"), false);
  });

  it("escapes untrusted text in draft comment mention emails", () => {
    const email = renderDraftCommentMentionEmail({
      caseId: "case-1",
      caseTitle: "Test v. Defendant",
      draftTitle: "Complaint",
      commentExcerpt: '<img src=x onerror=alert(1)> @you',
      authorEmail: "partner@firm.com",
      recipientEmail: "assoc@firm.com",
      siteUrl: "https://lawstack.ai",
    });
    assert.equal(email.html.includes("<img src=x"), false);
    assert.ok(email.html.includes("&lt;img src=x"));
  });

  it("renders all Supabase security notification variants with recovery CTA", () => {
    const types = [
      "password_changed_notification",
      "email_changed_notification",
      "phone_changed_notification",
      "mfa_factor_enrolled_notification",
      "mfa_factor_unenrolled_notification",
    ];
    for (const actionType of types) {
      const email = renderSecurityNoticeEmail({
        actionType,
        recipientEmail: "owner@firm.com",
        siteUrl: "https://lawstack.ai",
      });
      assert.ok(email.subject.length > 10);
      assert.ok(email.html.includes("Reset your password"));
      assert.ok(email.html.includes("https://lawstack.ai/forgot-password"));
    }
  });

  it("escapes untrusted firm/client strings in client intake invitations", () => {
    const email = renderClientIntakeInviteEmail({
      firmName: 'Smith & <img src=x onerror=alert(1)> LLP',
      intakeUrl: "https://lawstack.ai/intake/tok123",
      clientName: "<script>bad</script>",
      recipientEmail: "client@example.com",
      siteUrl: "https://lawstack.ai",
    });

    assert.equal(email.html.includes("<script>"), false);
    assert.equal(email.html.includes("<img src=x"), false);
    assert.ok(email.html.includes("&lt;script&gt;bad&lt;/script&gt;"));
  });

  it("escapes untrusted strings in public intake link and 7-day deletion warning emails", () => {
    const linkEmail = renderPublicIntakeLinkEmail({
      firmName: 'Smith & <img src=x onerror=alert(1)> LLP',
      intakeUrl: "https://lawstack.ai/intake/tok123",
      clientName: "<script>bad</script>",
      expiresAt: "Jan 30, 2027",
      recipientEmail: "client@example.com",
      siteUrl: "https://lawstack.ai",
    });
    assert.equal(linkEmail.html.includes("<script>"), false);
    assert.equal(linkEmail.html.includes("<img src=x"), false);

    const warnEmail = renderPublicIntakeExpiryWarningEmail({
      firmName: 'Smith & <img src=x onerror=alert(1)> LLP',
      intakeUrl: "https://lawstack.ai/intake/tok123",
      clientName: "<script>bad</script>",
      deletionDate: "Jan 30, 2027",
      daysRemaining: 7,
      recipientEmail: "client@example.com",
      siteUrl: "https://lawstack.ai",
    });
    assert.equal(warnEmail.html.includes("<script>"), false);
    assert.equal(warnEmail.html.includes("<img src=x"), false);
  });
});

describe("Supabase Auth Send Email Hook", () => {
  const secret = `v1,whsec_${Buffer.from("super-secret-lawstack-webhook-key").toString("base64")}`;

  it("verifies valid Standard Webhooks HMAC-SHA256 signatures", () => {
    const body = JSON.stringify({ hello: "world" });
    const nowMs = 1_750_000_000_000;
    const ts = String(Math.floor(nowMs / 1000));
    const id = "msg_12345";
    const sig = signWebhook(body, id, ts, secret);

    const ok = verifyStandardWebhookSignature(
      body,
      { webhookId: id, webhookTimestamp: ts, webhookSignature: sig },
      secret,
      { nowMs },
    );
    assert.deepEqual(ok, { valid: true });
  });

  it("rejects tampered bodies, wrong signatures, and stale timestamps", () => {
    const body = JSON.stringify({ hello: "world" });
    const nowMs = 1_750_000_000_000;
    const ts = String(Math.floor(nowMs / 1000));
    const id = "msg_12345";
    const sig = signWebhook(body, id, ts, secret);

    const tampered = verifyStandardWebhookSignature(
      JSON.stringify({ hello: "tampered" }),
      { webhookId: id, webhookTimestamp: ts, webhookSignature: sig },
      secret,
      { nowMs },
    );
    assert.equal(tampered.valid, false);

    const stale = verifyStandardWebhookSignature(
      body,
      {
        webhookId: id,
        webhookTimestamp: String(Math.floor(nowMs / 1000) - 600),
        webhookSignature: sig,
      },
      secret,
      { nowMs },
    );
    assert.equal(stale.valid, false);
  });

  it("builds clean first-party /auth/callback action URLs without redirect loops", () => {
    const magicUrl = buildSupabaseAuthActionUrl({
      siteUrl: "https://lawstack.ai",
      tokenHash: "tok_hash_1",
      actionType: "magiclink",
      redirectTo: "https://lawstack.ai/auth/callback?next=%2Fcases%2Fabc",
    });
    assert.equal(
      magicUrl,
      "https://lawstack.ai/auth/callback?token_hash=tok_hash_1&type=magiclink&next=%2Fcases%2Fabc",
    );

    const recoveryUrl = buildSupabaseAuthActionUrl({
      siteUrl: "https://lawstack.ai",
      tokenHash: "tok_hash_2",
      actionType: "recovery",
      redirectTo: "https://lawstack.ai/auth/callback?next=%2Fauth%2Fupdate-password",
    });
    assert.equal(
      recoveryUrl,
      "https://lawstack.ai/auth/callback?token_hash=tok_hash_2&type=recovery",
    );

    const safeFromLoop = buildSupabaseAuthActionUrl({
      siteUrl: "https://lawstack.ai",
      tokenHash: "tok_hash_3",
      actionType: "magiclink",
      redirectTo: "https://lawstack.ai/auth/callback",
    });
    assert.equal(
      safeFromLoop,
      "https://lawstack.ai/auth/callback?token_hash=tok_hash_3&type=magiclink",
    );
  });

  it("builds dual emails for Supabase Secure Email Change", () => {
    const prepared = buildEmailsForSupabaseAuthHook(
      {
        user: {
          email: "old@firm.com",
          new_email: "new@firm.com",
        },
        email_data: {
          email_action_type: "email_change",
          token: "111111",
          token_hash: "hash_for_new_email",
          token_new: "222222",
          token_hash_new: "hash_for_current_email",
          redirect_to: "https://lawstack.ai/settings",
        },
      },
      "https://lawstack.ai",
    );

    assert.equal(prepared.length, 2);
    assert.equal(prepared[0].to, "old@firm.com");
    assert.ok(prepared[0].email.html.includes("hash_for_current_email"));
    assert.ok(prepared[0].email.html.includes("111111"));

    assert.equal(prepared[1].to, "new@firm.com");
    assert.ok(prepared[1].email.html.includes("hash_for_new_email"));
    assert.ok(prepared[1].email.html.includes("222222"));
  });

  it("generates and commits static Supabase Go templates with required placeholders", () => {
    const keys = [
      "magic_link",
      "confirmation",
      "recovery",
      "invite",
      "email_change",
      "reauthentication",
    ];

    for (const key of keys) {
      const rendered = renderSupabaseStaticTemplate(key, "{{ .SiteURL }}");
      const fileContent = readFileSync(
        resolve(process.cwd(), `supabase/templates/${key}.html`),
        "utf8",
      );
      assert.equal(
        fileContent.trim(),
        rendered.html.trim(),
        `supabase/templates/${key}.html is out of sync with renderSupabaseStaticTemplate`,
      );
      assert.ok(fileContent.includes("Lawstack"));
      assert.ok(fileContent.includes("{{ .SiteURL }}/brand/lawstack-mark.png"));
      if (key === "reauthentication") {
        assert.ok(rendered.html.includes("{{ .Token }}"));
        assert.ok(fileContent.includes("{{ .Token }}"));
      } else {
        assert.ok(rendered.html.includes("{{ .ConfirmationURL }}"));
        assert.ok(fileContent.includes("{{ .ConfirmationURL }}"));
      }
    }
  });
});
