import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it } from "node:test";
import { buildOnboardingSteps } from "../src/lib/onboarding/state.ts";

const root = process.cwd();

function read(relPath) {
  return readFileSync(resolve(root, relPath), "utf-8");
}

describe("example matter and onboarding cleanup invariants", () => {
  it("removes obsolete example-matter generator files", () => {
    assert.equal(
      existsSync(resolve(root, "src/components/dashboard/example-case-button.tsx")),
      false,
    );
    assert.equal(
      existsSync(resolve(root, "src/lib/cases/create-example-case.ts")),
      false,
    );
    assert.equal(
      existsSync(resolve(root, "src/app/api/onboarding/example-case/route.ts")),
      false,
    );
  });

  it("keeps onboarding steps free of example-matter copy", () => {
    for (const orgType of ["LAW_FIRM", "IN_HOUSE", "COURT"]) {
      const steps = buildOnboardingSteps({
        aiReady: true,
        caseCount: 0,
        hasFactsOrEvidence: false,
        hasAnalysis: false,
        manualSteps: {},
        orgType,
        role: "OWNER",
        isSuperAdmin: false,
      });

      for (const step of steps) {
        assert.doesNotMatch(step.description, /example|Smith v\. Acme/i);
      }
    }
  });

  it("removes the always-open How Lawstack works guide from the sidebar", () => {
    const sidebar = read("src/components/dashboard/sidebar.tsx");
    assert.doesNotMatch(sidebar, /How Lawstack works/);
    assert.doesNotMatch(sidebar, /ExampleCaseButton/);
  });

  it("removes example-matter buttons from Home, Matters directory, and Getting Started", () => {
    for (const file of [
      "src/components/dashboard/signed-in-landing.tsx",
      "src/components/dashboard/cases-directory.tsx",
      "src/components/dashboard/getting-started-panel.tsx",
    ]) {
      const content = read(file);
      assert.doesNotMatch(content, /ExampleCaseButton/);
      assert.doesNotMatch(content, /\/api\/onboarding\/example-case/);
      assert.doesNotMatch(content, /Smith v\. Acme/);
    }
  });
});

describe("settings and admin scope clarity invariants", () => {
  it("separates sidebar navigation into Workspace, Organization, Your Account, and Platform Admin", () => {
    const sidebar = read("src/components/dashboard/sidebar.tsx");
    assert.match(sidebar, /Organization · \{orgName\}/);
    assert.match(sidebar, /Your Account/);
    assert.match(sidebar, /Platform Admin/);
    assert.match(sidebar, /\/settings\/account/);
    assert.match(sidebar, /\/settings\/integrations/);
  });

  it("keeps /settings strictly Organization-scoped and moves personal Account to /settings/account", () => {
    const orgPage = read("src/app/(workspace)/settings/page.tsx");
    const orgView = read("src/components/settings/settings-organization-view.tsx");
    const accountView = read("src/components/settings/account-settings-view.tsx");
    const accountPage = read("src/app/(workspace)/settings/account/page.tsx");

    assert.match(orgView, /<ScopeBadge scope="organization"/);
    assert.doesNotMatch(orgPage, /<CardTitle>Account<\/CardTitle>/);
    assert.match(accountView, /<ScopeBadge scope="user"/);
    assert.doesNotMatch(accountPage, /getWorkspaceOnboarding/);
  });

  it("labels Integrations as Personal and Clio/MyCase as Per matter", () => {
    const page = read("src/app/(workspace)/settings/integrations/page.tsx");
    const panel = read("src/components/settings/integrations-panel.tsx");

    assert.match(page, /<ScopeBadge scope="user"/);
    assert.match(panel, /<ScopeBadge scope="user"/);
    assert.match(panel, /<ScopeBadge scope="matter"/);
  });

  it("keeps Organization Analytics free of developer evals and restricts /api/evals/* to Super Admin", () => {
    const analytics = read("src/components/settings/analytics-dashboard.tsx");
    assert.doesNotMatch(analytics, /\/api\/evals\/run/);
    assert.doesNotMatch(analytics, /Run deterministic evals/);

    for (const file of [
      "src/app/api/evals/route.ts",
      "src/app/api/evals/run/route.ts",
      "src/app/api/evals/[runId]/route.ts",
    ]) {
      const route = read(file);
      assert.match(route, /isSuperAdminSession\(session\)/);
      assert.doesNotMatch(route, /isAdminRole/);
    }
  });

  it("enforces org-admin authorization on PATCH /api/settings/org-intake", () => {
    const route = read("src/app/api/settings/org-intake/route.ts");
    assert.match(route, /canEditOrganizationDetails\(session\.role, session\.isSuperAdmin\)/);
  });

  it("labels Platform Admin pages explicitly with Platform ScopeBadge", () => {
    for (const file of [
      "src/components/admin/admin-api-keys-panel.tsx",
      "src/components/admin/admin-emails-panel.tsx",
      "src/components/admin/evals-dashboard.tsx",
    ]) {
      const content = read(file);
      assert.match(content, /<ScopeBadge scope="platform"/);
    }
  });
});

describe("dashboard onboarding SSR defer", () => {
  it("omits SSR onboarding seed so the panel client-fetches", () => {
    const page = read("src/app/(workspace)/dashboard/page.tsx");
    assert.doesNotMatch(page, /getWorkspaceOnboarding/);
    assert.doesNotMatch(page, /initialOnboarding/);

    const panel = read("src/components/dashboard/getting-started-panel.tsx");
    assert.match(
      panel,
      /initialData === undefined/,
      "undefined initialData triggers client load",
    );
    assert.match(panel, /\/api\/onboarding/);
  });
});
