import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  PUBLIC_INTAKE_EXPIRY_DAYS,
  PUBLIC_INTAKE_MS_PER_DAY,
  PUBLIC_INTAKE_WARNING_DAYS_BEFORE_EXPIRY,
  computePublicIntakeExpiresAt,
  daysUntilPublicIntakeDeletion,
  isIntakeLinkVisibleToLawFirm,
  isLawFirmInvitation,
  shouldDeleteExpiredPublicIntake,
  shouldSendPublicIntakeExpiryWarning,
} from "../src/lib/client-intake/public-lifecycle.ts";
import {
  renderPublicIntakeExpiryWarningEmail,
  renderPublicIntakeLinkEmail,
} from "../src/lib/email/templates.ts";

const root = process.cwd();
const read = (rel) => readFileSync(path.join(root, rel), "utf8");

describe("public intake visibility and invitation policy", () => {
  it("only treats law-firm-initiated unfinished links as firm invitations", () => {
    assert.equal(isLawFirmInvitation({ source: "LAWYER", status: "PENDING" }), true);
    assert.equal(isLawFirmInvitation({ source: "LAWYER", status: "IN_PROGRESS" }), true);
    assert.equal(isLawFirmInvitation({ source: "LAWYER", status: "COMPLETED" }), false);
    assert.equal(isLawFirmInvitation({ source: "FIRM_PORTAL", status: "PENDING" }), false);
    assert.equal(isLawFirmInvitation({ source: "FIRM_PORTAL", status: "IN_PROGRESS" }), false);
    assert.equal(isLawFirmInvitation({ source: "FIRM_PORTAL", status: "COMPLETED" }), false);
  });

  it("hides unfinished public firm portal intakes from the law firm until fully submitted", () => {
    assert.equal(
      isIntakeLinkVisibleToLawFirm({
        source: "FIRM_PORTAL",
        status: "PENDING",
        completedAt: null,
        caseId: null,
      }),
      false,
    );
    assert.equal(
      isIntakeLinkVisibleToLawFirm({
        source: "FIRM_PORTAL",
        status: "IN_PROGRESS",
        completedAt: null,
        caseId: null,
      }),
      false,
    );
    assert.equal(
      isIntakeLinkVisibleToLawFirm({
        source: "FIRM_PORTAL",
        status: "COMPLETED",
        completedAt: null,
        caseId: null,
      }),
      false,
    );
    assert.equal(
      isIntakeLinkVisibleToLawFirm({
        source: "FIRM_PORTAL",
        status: "COMPLETED",
        completedAt: new Date().toISOString(),
        caseId: "case_123",
      }),
      true,
    );
    assert.equal(
      isIntakeLinkVisibleToLawFirm({
        source: "LAWYER",
        status: "PENDING",
        completedAt: null,
        caseId: null,
      }),
      true,
    );
  });
});

describe("public intake 30-day expiry, 7-day deletion warning, and auto-deletion policy", () => {
  const day0 = Date.UTC(2026, 0, 1, 12, 0, 0);
  const expiresAt = computePublicIntakeExpiresAt(day0);

  it("sets public intake expiration to 30 days from creation", () => {
    assert.equal(PUBLIC_INTAKE_EXPIRY_DAYS, 30);
    assert.equal(PUBLIC_INTAKE_WARNING_DAYS_BEFORE_EXPIRY, 7);
    assert.equal(expiresAt.getTime() - day0, 30 * PUBLIC_INTAKE_MS_PER_DAY);
  });

  it("triggers the 7-day deletion warning only within 7 days before expiry and only once", () => {
    const baseDraft = {
      source: "FIRM_PORTAL",
      status: "IN_PROGRESS",
      caseId: null,
      revokedAt: null,
      clientEmail: "client@example.com",
      expiresAt,
      expiryWarningSentAt: null,
    };

    // Day 22 (8 days remaining): too early
    const day22 = day0 + 22 * PUBLIC_INTAKE_MS_PER_DAY;
    assert.equal(shouldSendPublicIntakeExpiryWarning(baseDraft, day22), false);

    // Day 23 (7 days remaining): warn now
    const day23 = day0 + 23 * PUBLIC_INTAKE_MS_PER_DAY;
    assert.equal(shouldSendPublicIntakeExpiryWarning(baseDraft, day23), true);
    assert.equal(daysUntilPublicIntakeDeletion(expiresAt, day23), 7);

    // Already warned: do not send twice
    assert.equal(
      shouldSendPublicIntakeExpiryWarning(
        { ...baseDraft, expiryWarningSentAt: new Date(day23) },
        day0 + 24 * PUBLIC_INTAKE_MS_PER_DAY,
      ),
      false,
    );

    // Completed or tied to a matter: never warn
    assert.equal(
      shouldSendPublicIntakeExpiryWarning(
        { ...baseDraft, status: "COMPLETED", caseId: "case_1" },
        day23,
      ),
      false,
    );

    // Lawyer-initiated invite: never part of public auto-deletion warning
    assert.equal(
      shouldSendPublicIntakeExpiryWarning({ ...baseDraft, source: "LAWYER" }, day23),
      false,
    );

    // Already expired (day 30): delete instead of warning
    const day30 = day0 + 30 * PUBLIC_INTAKE_MS_PER_DAY;
    assert.equal(shouldSendPublicIntakeExpiryWarning(baseDraft, day30), false);
  });

  it("deletes unfinished public intake drafts after 30 days but preserves completed or lawyer intakes", () => {
    const baseDraft = {
      source: "FIRM_PORTAL",
      status: "IN_PROGRESS",
      caseId: null,
      expiresAt,
      createdAt: new Date(day0),
    };

    assert.equal(
      shouldDeleteExpiredPublicIntake(baseDraft, day0 + 29 * PUBLIC_INTAKE_MS_PER_DAY),
      false,
    );
    assert.equal(
      shouldDeleteExpiredPublicIntake(baseDraft, day0 + 30 * PUBLIC_INTAKE_MS_PER_DAY),
      true,
    );

    // Legacy FIRM_PORTAL row with null expiresAt older than 30 days
    assert.equal(
      shouldDeleteExpiredPublicIntake(
        { ...baseDraft, expiresAt: null },
        day0 + 30 * PUBLIC_INTAKE_MS_PER_DAY,
      ),
      true,
    );
    assert.equal(
      shouldDeleteExpiredPublicIntake(
        { ...baseDraft, expiresAt: null },
        day0 + 10 * PUBLIC_INTAKE_MS_PER_DAY,
      ),
      false,
    );

    // Completed public intake or lawyer invite must never be auto-deleted
    assert.equal(
      shouldDeleteExpiredPublicIntake(
        { ...baseDraft, status: "COMPLETED", caseId: "case_1" },
        day0 + 45 * PUBLIC_INTAKE_MS_PER_DAY,
      ),
      false,
    );
    assert.equal(
      shouldDeleteExpiredPublicIntake(
        { ...baseDraft, source: "LAWYER" },
        day0 + 45 * PUBLIC_INTAKE_MS_PER_DAY,
      ),
      false,
    );
  });
});

describe("public intake lifecycle emails", () => {
  it("renders the 30-day public intake link email with clear completion and deletion notice", () => {
    const rendered = renderPublicIntakeLinkEmail({
      firmName: "ProBro <Legal>",
      intakeUrl: "https://www.lawstack.fyi/intake/tok_public_1",
      clientName: "Jane <Doe>",
      expiresAt: "Jan 30, 2027",
      recipientEmail: "jane@example.com",
      siteUrl: "https://www.lawstack.fyi",
    });

    assert.match(rendered.subject, /30 days to complete/i);
    assert.ok(rendered.html.includes("https://www.lawstack.fyi/intake/tok_public_1"));
    assert.ok(rendered.html.includes("30 days"));
    assert.ok(rendered.html.includes("7 days before"));
    assert.ok(rendered.html.includes("ProBro &lt;Legal&gt;"));
    assert.equal(rendered.html.includes("<Legal>"), false);
    assert.match(rendered.text, /30 days/i);
    assert.match(rendered.text, /7 days before/i);
    assert.match(rendered.text, /https:\/\/www\.lawstack\.fyi\/intake\/tok_public_1/);
  });

  it("renders the 7-day deletion warning email stating intake link and details will be deleted", () => {
    const rendered = renderPublicIntakeExpiryWarningEmail({
      firmName: "ProBro Legal",
      intakeUrl: "https://www.lawstack.fyi/intake/tok_public_1",
      clientName: "Jane Doe",
      deletionDate: "Jan 30, 2027",
      daysRemaining: 7,
      recipientEmail: "jane@example.com",
      siteUrl: "https://www.lawstack.fyi",
    });

    assert.match(rendered.subject, /intake link and details.*will be deleted/i);
    assert.match(rendered.html, /intake link and details.*will be deleted/i);
    assert.ok(rendered.html.includes("Jan 30, 2027"));
    assert.ok(rendered.html.includes("https://www.lawstack.fyi/intake/tok_public_1"));
    assert.match(rendered.text, /intake link and details.*will be deleted/i);
    assert.match(rendered.text, /choose not to submit/i);
  });
});

describe("public intake lifecycle end-to-end wiring", () => {
  it("does not create a public intake draft on page visit and requires contact details + sends 30-day email", () => {
    const loader = read("src/components/client-intake/firm-intake-session-loader.tsx");
    assert.doesNotMatch(loader, /useEffect/, "must not auto-create a DB draft on page mount");
    assert.match(loader, /PublicIntakeContactForm/);
    assert.match(loader, /publicLinkNotice/);
    assert.match(loader, /method:\s*"DELETE"/);

    const route = read("src/app/api/public/firm-intake/[slug]/route.ts");
    assert.match(route, /validateClientIntakeContact/);
    assert.match(route, /CONTACT_REQUIRED/);
    assert.match(route, /sendPublicIntakeContinuationEmail/);
    assert.match(route, /export async function DELETE\s*\(/);

    const sessionLib = read("src/lib/client-intake/firm-intake-session.ts");
    assert.match(sessionLib, /computePublicIntakeExpiresAt/);
    assert.match(sessionLib, /PUBLIC_INTAKE_COOKIE_MAX_AGE_SEC/);
  });

  it("hides unfinished public portal drafts across all firm APIs and inbox UI", () => {
    const inboxLinks = read("src/lib/client-intake/inbox-links.ts");
    assert.match(inboxLinks, /export function firmVisibleClientIntakeLinksWhere/);
    assert.match(inboxLinks, /source:\s*"LAWYER"/);
    assert.match(inboxLinks, /status:\s*"COMPLETED"/);

    const linksRoute = read("src/app/api/client-intake-links/route.ts");
    assert.match(linksRoute, /firmVisibleClientIntakeLinksWhere\(\)/);

    const linkIdRoute = read("src/app/api/client-intake-links/[linkId]/route.ts");
    assert.match(linkIdRoute, /firmVisibleClientIntakeLinksWhere\(\)/);

    const sendEmailRoute = read("src/app/api/client-intake-links/[linkId]/send-email/route.ts");
    assert.match(sendEmailRoute, /firmVisibleClientIntakeLinksWhere\(\)/);

    const inboxUi = read("src/components/client-intake/client-intake-inbox.tsx");
    assert.match(inboxUi, /isLawFirmInvitation\(link\)/);

    const service = read("src/lib/client-intake/service.ts");
    assert.doesNotMatch(service, /status:\s*complete\s*\?\s*"COMPLETED"\s*:\s*"IN_PROGRESS"/);
  });

  it("schedules the daily public intake lifecycle cron and includes idempotent Prisma + Supabase migrations", () => {
    const cronRoute = read("src/app/api/cron/public-intake-lifecycle/route.ts");
    assert.match(cronRoute, /runPublicIntakeLifecycle/);
    assert.match(cronRoute, /CRON_SECRET/);

    const vercelConfig = JSON.parse(read("vercel.json"));
    const paths = (vercelConfig.crons ?? []).map((c) => c.path);
    assert.ok(paths.includes("/api/cron/public-intake-lifecycle"));

    const prismaSqlPath = path.join(
      root,
      "prisma/migrations/20261231100000_public_intake_lifecycle/migration.sql",
    );
    const supabaseSqlPath = path.join(
      root,
      "supabase/migrations/20261231100000_public_intake_lifecycle.sql",
    );
    assert.equal(existsSync(prismaSqlPath), true);
    assert.equal(existsSync(supabaseSqlPath), true);

    const prismaSql = readFileSync(prismaSqlPath, "utf8");
    const supabaseSql = readFileSync(supabaseSqlPath, "utf8");
    assert.match(prismaSql, /ADD COLUMN IF NOT EXISTS "public_link_email_sent_at"/);
    assert.match(prismaSql, /ADD COLUMN IF NOT EXISTS "expiry_warning_sent_at"/);
    assert.match(prismaSql, /INTERVAL '30 days'/);
    assert.match(supabaseSql, /ADD COLUMN IF NOT EXISTS public_link_email_sent_at/);
    assert.match(supabaseSql, /ADD COLUMN IF NOT EXISTS expiry_warning_sent_at/);
    assert.match(supabaseSql, /INTERVAL '30 days'/);
  });
});
