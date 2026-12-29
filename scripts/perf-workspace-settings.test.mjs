import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

describe("Workspace, settings & admin performance invariants", () => {
  it("DashboardSidebar gates org-metrics AI summary fetch to super admins", () => {
    const sidebar = readFileSync(
      new URL("../src/components/dashboard/sidebar.tsx", import.meta.url),
      "utf8",
    );
    assert.match(sidebar, /useWorkspaceAiSummary\(\s*orgId,\s*isSuperAdmin/);
  });

  it("TeamSettingsView fetches members and invitations concurrently with Promise.all", () => {
    const teamView = readFileSync(
      new URL("../src/components/settings/team-settings-view.tsx", import.meta.url),
      "utf8",
    );
    assert.match(teamView, /Promise\.all\(\[/);
  });

  it("Settings organization API includes intake settings to avoid second sequential fetch", () => {
    const route = readFileSync(
      new URL("../src/app/api/settings/organization/route.ts", import.meta.url),
      "utf8",
    );
    assert.match(route, /intakeSlug:\s*true/);
    assert.match(route, /publicIntakeEnabled:\s*true/);

    const view = readFileSync(
      new URL(
        "../src/components/settings/settings-organization-view.tsx",
        import.meta.url,
      ),
      "utf8",
    );
    assert.match(view, /initialSettings=\{intake\}/);
  });

  it("workspace-home-cases uses slim Prisma select instead of full Case include", () => {
    const homeCases = readFileSync(
      new URL("../src/lib/workspace/workspace-home-cases.ts", import.meta.url),
      "utf8",
    );
    assert.match(homeCases, /export const workspaceHomeCaseSelect/);
    assert.match(homeCases, /select:\s*workspaceHomeCaseSelect/);
  });

  it("client-fetched settings and admin panels avoid no-op router.refresh() calls", () => {
    for (const relPath of [
      "../src/components/settings/team-access-panel.tsx",
      "../src/components/settings/integrations-panel.tsx",
      "../src/components/admin/admin-organizations-panel.tsx",
      "../src/components/admin/admin-api-keys-panel.tsx",
    ]) {
      const content = readFileSync(new URL(relPath, import.meta.url), "utf8");
      assert.doesNotMatch(
        content,
        /router\.refresh\(\)/,
        `${relPath} should not call no-op router.refresh()`,
      );
    }
  });
});
