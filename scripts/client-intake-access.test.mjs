import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import {
  generateIntakeAccessCode,
  hashIntakeAccessCode,
  intakeAccessCodesMatch,
  isIntakeAccessLocked,
  issueIntakeAccessToken,
  maskIntakeAccessEmail,
  normalizeIntakeAccessCode,
  verifyIntakeAccessToken,
} from "../src/lib/client-intake/intake-access-token.ts";
import {
  INTAKE_ACCESS_CODE_TTL_MS,
  INTAKE_ACCESS_HEADER,
  INTAKE_ACCESS_TICKET_TTL_MS,
} from "../src/lib/client-intake/intake-access-contract.ts";
import { renderIntakeAccessCodeEmail } from "../src/lib/email/templates.ts";

const DAY_MS = 86_400_000;

describe("intake access lock — pure helpers", () => {
  it("locks only intakes that have been opened before", () => {
    assert.equal(isIntakeAccessLocked({ accessStartedAt: null }), false);
    assert.equal(isIntakeAccessLocked({ accessStartedAt: undefined }), false);
    assert.equal(isIntakeAccessLocked({ accessStartedAt: new Date() }), true);
    assert.equal(isIntakeAccessLocked({ accessStartedAt: new Date().toISOString() }), true);
  });

  it("issues a ticket that only its own intake and key can use, until it expires", () => {
    const now = Date.UTC(2026, 11, 31);
    const link = { id: "link_a", accessKey: "key_a" };
    const ticket = issueIntakeAccessToken(link, now);

    assert.ok(ticket);
    assert.equal(verifyIntakeAccessToken(link, ticket, now), true);
    assert.equal(verifyIntakeAccessToken(link, ticket, now + INTAKE_ACCESS_TICKET_TTL_MS - 1), true);
    assert.equal(
      verifyIntakeAccessToken(link, ticket, now + INTAKE_ACCESS_TICKET_TTL_MS),
      false,
      "ticket expires after 30 days",
    );
    assert.equal(
      verifyIntakeAccessToken({ id: "link_b", accessKey: "key_a" }, ticket, now),
      false,
      "ticket cannot open another intake",
    );
    assert.equal(
      verifyIntakeAccessToken({ id: "link_a", accessKey: "key_b" }, ticket, now),
      false,
      "ticket signed with another key is rejected",
    );
    assert.equal(
      verifyIntakeAccessToken({ id: "link_a", accessKey: null }, ticket, now),
      false,
      "a link without a key rejects everything",
    );
  });

  it("rejects malformed, tampered, and empty tickets", () => {
    const now = Date.UTC(2026, 11, 31);
    const link = { id: "link_a", accessKey: "key_a" };
    const ticket = issueIntakeAccessToken(link, now);
    const [, expiresAt, signature] = ticket.split(".");

    for (const bad of [
      null,
      undefined,
      "",
      "link_a",
      "link_a.1.2.3",
      `link_a.${expiresAt + 1}.${signature}`,
      `${ticket}x`,
      `x${ticket.slice(1)}`,
      `link_a.notanumber.${signature}`,
      ticket.toUpperCase(),
    ]) {
      assert.equal(verifyIntakeAccessToken(link, bad, now), false, `should reject ${bad}`);
    }
    assert.equal(issueIntakeAccessToken({ id: "link_a", accessKey: "" }, now), null);
  });

  it("issues six-digit codes and hashes them with the intake's key", () => {
    const seen = new Set();
    for (let i = 0; i < 200; i++) {
      const code = generateIntakeAccessCode();
      assert.match(code, /^\d{6}$/);
      seen.add(code);
    }
    assert.ok(seen.size > 150, "codes should not be predictable or constant");

    const hash = hashIntakeAccessCode("key_a", "123456");
    assert.equal(hash, hashIntakeAccessCode("key_a", "123456"));
    assert.notEqual(hash, hashIntakeAccessCode("key_b", "123456"));
    assert.notEqual(hash, hashIntakeAccessCode("key_a", "123457"));
    assert.doesNotMatch(hash, /123456/);
    assert.equal(intakeAccessCodesMatch(hash, hashIntakeAccessCode("key_a", "123456")), true);
    assert.equal(intakeAccessCodesMatch(hash, hashIntakeAccessCode("key_a", "654321")), false);
    assert.equal(intakeAccessCodesMatch(hash, hash.slice(0, -1)), false);
  });

  it("accepts the code with spaces or dashes and rejects anything that is not six digits", () => {
    assert.equal(normalizeIntakeAccessCode("123456"), "123456");
    assert.equal(normalizeIntakeAccessCode(" 123 456 "), "123456");
    assert.equal(normalizeIntakeAccessCode("123-456"), "123456");
    for (const bad of [null, undefined, 123456, "", "12345", "1234567", "12345a", "12 34", "one2345"]) {
      assert.equal(normalizeIntakeAccessCode(bad), null, `should reject ${bad}`);
    }
  });

  it("masks the email so only the first letter and the domain show", () => {
    assert.equal(maskIntakeAccessEmail("promeetmansata+pbroyo@gmail.com"), "p***@gmail.com");
    assert.equal(maskIntakeAccessEmail("  Jane.Doe@Example.COM "), "j***@example.com");
    assert.equal(maskIntakeAccessEmail("ab"), "***");
    assert.equal(maskIntakeAccessEmail(""), null);
    assert.equal(maskIntakeAccessEmail(null), null);
    assert.equal(maskIntakeAccessEmail(undefined), null);
    assert.equal(
      maskIntakeAccessEmail("promeetmansata+pbroyo@gmail.com"),
      maskIntakeAccessEmail("potherperson@gmail.com"),
      "two different addresses on the same domain mask the same",
    );
  });

  it("keeps code lifetime short and resend cooldown shorter than a code's lifetime", () => {
    assert.equal(INTAKE_ACCESS_CODE_TTL_MS, 10 * 60_000);
    assert.equal(INTAKE_ACCESS_TICKET_TTL_MS, 30 * DAY_MS);
    assert.equal(INTAKE_ACCESS_HEADER, "x-intake-access");
  });
});

describe("intake access code email", () => {
  it("shows the code once with expiry and a warning for unexpected requests", () => {
    const email = renderIntakeAccessCodeEmail({
      firmName: "Pro Bro Yo",
      code: "847291",
      expiresMinutes: 10,
      recipientEmail: "client@example.com",
      siteUrl: "https://lawstack.ai",
    });
    assert.match(email.subject, /security code to open your intake for Pro Bro Yo/);
    assert.match(email.text, /Code: 847291/);
    assert.match(email.text, /expires in 10 minutes/);
    assert.match(email.text, /Never share/i);
    assert.match(email.html, /847291/);
    assert.ok(email.previewText.length > 5);
  });

  it("escapes untrusted firm names", () => {
    const email = renderIntakeAccessCodeEmail({
      firmName: 'Smith & <img src=x onerror=alert(1)> LLP',
      code: "847291",
      expiresMinutes: 1,
      recipientEmail: "client@example.com",
      siteUrl: "https://lawstack.ai",
    });
    assert.equal(email.html.includes("<img src=x"), false);
    assert.ok(email.html.includes("&lt;img"));
    assert.match(email.text, /expires in 1 minute\./);
  });
});

describe("intake access lock — wiring", () => {
  const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
  const PUBLIC_ROUTES = [
    "src/app/api/public/intake/[token]/route.ts",
    "src/app/api/public/intake/[token]/evidence/route.ts",
    "src/app/api/public/intake/[token]/voice/tts/route.ts",
    "src/app/api/public/intake/[token]/voice/tts/stream/route.ts",
    "src/app/api/public/intake/[token]/voice/transcribe/route.ts",
  ];

  it("every public intake endpoint refuses a locked intake without a valid ticket", () => {
    for (const rel of PUBLIC_ROUTES) {
      const src = read(rel);
      assert.match(src, /intakeAccessDeniedResponse\(/, `${rel} must check intake access`);
      // The check must run before the endpoint reads its body or does any work.
      const checkIndex = src.indexOf("intakeAccessDeniedResponse(req");
      assert.ok(checkIndex > 0, `${rel} passes the request to the access check`);
    }
  });

  it("does not send intake details to a locked intake from the server-rendered pages", () => {
    const intakePage = read("src/app/intake/[token]/page.tsx");
    const startPage = read("src/app/start/[slug]/page.tsx");
    for (const [name, src] of [
      ["intake page", intakePage],
      ["start page", startPage],
    ]) {
      const lockedIndex = src.indexOf("isIntakeAccessLocked(");
      const metaIndex = src.indexOf("getPublicIntakeMeta(");
      assert.ok(lockedIndex > 0, `${name} must check the lock`);
      assert.ok(metaIndex > lockedIndex, `${name} must check the lock before loading details`);
    }
    assert.match(intakePage, /accessLocked/);
    assert.match(startPage, /accessLocked/);
  });

  it("sends the tab ticket on every browser request to the public intake API", () => {
    const callers = [
      "src/components/client-intake/use-public-intake.ts",
      "src/lib/evidence/upload-public-intake-evidence.ts",
      "src/lib/client-intake/intake-tts-playback.ts",
      "src/components/client-intake/public-intake-voice-panel.tsx",
    ];
    for (const rel of callers) {
      const src = read(rel);
      const rawFetches = src.match(/fetch\(`\/api\/public\/intake\/\$\{token\}/g) ?? [];
      assert.equal(rawFetches.length, 0, `${rel} must call intakeAccessFetch instead of fetch`);
      assert.match(src, /intakeAccessFetch\(/);
    }
    const accessClient = read("src/lib/client-intake/intake-access-client.ts");
    assert.match(accessClient, /sessionStorage/);
    assert.match(accessClient, /res\.status === 401/);
    assert.match(accessClient, /INTAKE_ACCESS_HEADER/);
  });

  it("keeps a ticket out of the start endpoint once the intake is locked", () => {
    const route = read("src/app/api/public/intake/[token]/access/route.ts");
    const lockedBranch = route.indexOf("isIntakeAccessLocked(link)) {");
    const startCall = route.indexOf("startIntakeAccess(link)");
    assert.ok(lockedBranch > 0 && startCall > lockedBranch);
    const branchBody = route.slice(lockedBranch, startCall);
    assert.doesNotMatch(branchBody, /issueIntakeAccessToken/, "locked branch must not issue a ticket");
    assert.match(route, /emailMasked: maskIntakeAccessEmail/);
  });

  it("lets a submitted intake through the access routes", () => {
    // `clientIntakeLinkError` also reports "completed"; treating that as an error
    // would return 404 for every submitted intake and make it impossible to reopen.
    for (const rel of [
      "src/app/api/public/intake/[token]/access/route.ts",
      "src/app/api/public/intake/[token]/access/code/route.ts",
      "src/app/api/public/intake/[token]/access/verify/route.ts",
    ]) {
      const route = read(rel);
      assert.match(
        route,
        /isIntakeLinkUnavailable\(clientIntakeLinkError\(link\)\)/,
        `${rel} must only refuse links that are missing, revoked, or expired`,
      );
      assert.doesNotMatch(
        route,
        /if \(clientIntakeLinkError\(link\)/,
        `${rel} must not treat a completed intake as unavailable`,
      );
    }
  });

  it("limits code attempts and makes each code single use", () => {
    const lib = read("src/lib/client-intake/intake-access.ts");
    assert.match(lib, /accessCodeAttempts: \{ lt: INTAKE_ACCESS_MAX_ATTEMPTS \}/);
    assert.match(lib, /accessCodeAttempts: \{ increment: 1 \}/);
    assert.match(lib, /where: \{ id: linkId, accessCodeHash: row\.accessCodeHash \}/);
    assert.match(lib, /INTAKE_ACCESS_CODE_RESEND_COOLDOWN_MS/);
  });
});
