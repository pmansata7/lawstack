import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  SUPER_ADMIN_EMAIL,
  SUPER_ADMIN_PATH,
  isLegacyAiSettingsPath,
  isSuperAdminEmail,
  isSuperAdminPath,
  isSuperAdminSession,
} from "../src/lib/auth/super-admin.ts";
import { buildOnboardingSteps } from "../src/lib/onboarding/state.ts";
import { PRODUCT_CAPABILITIES } from "../src/lib/workspace/product-guide.ts";

describe("super admin identity", () => {
  it("hardcodes the super admin email and admin path", () => {
    assert.equal(SUPER_ADMIN_EMAIL, "promeetmansata@gmail.com");
    assert.equal(SUPER_ADMIN_PATH, "/admin");
  });

  it("matches only promeetmansata@gmail.com (case- and whitespace-insensitive)", () => {
    assert.equal(isSuperAdminEmail("promeetmansata@gmail.com"), true);
    assert.equal(isSuperAdminEmail("PROMEETMANSATA@GMAIL.COM"), true);
    assert.equal(isSuperAdminEmail("  PromeetMansata@gmail.com  "), true);

    assert.equal(isSuperAdminEmail("partner@acmelaw.com"), false);
    assert.equal(isSuperAdminEmail("promeetmansata@gmail.com.evil.com"), false);
    assert.equal(isSuperAdminEmail("other+promeetmansata@gmail.com"), false);
    assert.equal(isSuperAdminEmail(""), false);
    assert.equal(isSuperAdminEmail(null), false);
    assert.equal(isSuperAdminEmail(undefined), false);
  });

  it("validates super admin sessions without trusting forged flags", () => {
    assert.equal(
      isSuperAdminSession({
        email: "promeetmansata@gmail.com",
        isSuperAdmin: true,
      }),
      true,
    );
    assert.equal(
      isSuperAdminSession({
        email: "partner@lawfirm.com",
        isSuperAdmin: true,
      }),
      false,
    );
    assert.equal(
      isSuperAdminSession({
        email: "promeetmansata@gmail.com",
        isSuperAdmin: false,
      }),
      false,
    );
    assert.equal(isSuperAdminSession(null), false);
  });
});

describe("super admin route matchers", () => {
  it("matches /admin and nested admin routes without false positives", () => {
    assert.equal(isSuperAdminPath("/admin"), true);
    assert.equal(isSuperAdminPath("/admin/api-keys"), true);
    assert.equal(isSuperAdminPath("/administrator"), false);
    assert.equal(isSuperAdminPath("/dashboard"), false);
  });

  it("matches legacy /settings/ai routes without false positives", () => {
    assert.equal(isLegacyAiSettingsPath("/settings/ai"), true);
    assert.equal(isLegacyAiSettingsPath("/settings/ai/keys"), true);
    assert.equal(isLegacyAiSettingsPath("/settings/air"), false);
    assert.equal(isLegacyAiSettingsPath("/settings"), false);
  });
});

describe("law firm workspace surfaces exclude API key configuration", () => {
  it("omits configure_ai onboarding step for law firm users", () => {
    const firmSteps = buildOnboardingSteps({
      aiReady: false,
      caseCount: 0,
      hasFactsOrEvidence: false,
      hasAnalysis: false,
      manualSteps: {},
      orgType: "LAW_FIRM",
      role: "OWNER",
      isSuperAdmin: false,
    });

    assert.equal(
      firmSteps.some((step) => step.id === "configure_ai"),
      false,
    );
    assert.equal(
      firmSteps.some((step) => step.href.includes("/settings/ai")),
      false,
    );
    assert.deepEqual(
      firmSteps.map((step) => step.id),
      ["open_matter", "build_record", "run_analysis"],
    );
  });

  it("includes configure_ai pointing to /admin only for super admin", () => {
    const adminSteps = buildOnboardingSteps({
      aiReady: false,
      caseCount: 0,
      hasFactsOrEvidence: false,
      hasAnalysis: false,
      manualSteps: {},
      orgType: "LAW_FIRM",
      role: "OWNER",
      isSuperAdmin: true,
    });

    const aiStep = adminSteps.find((step) => step.id === "configure_ai");
    assert.ok(aiStep);
    assert.equal(aiStep.href, "/admin");
  });

  it("keeps PRODUCT_CAPABILITIES free of /settings/ai links", () => {
    assert.equal(
      PRODUCT_CAPABILITIES.some((cap) => cap.href === "/settings/ai"),
      false,
    );
  });
});
