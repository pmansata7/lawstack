import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const ROUTE_PATH = new URL(
  "../src/app/api/workspace/org-metrics/route.ts",
  import.meta.url,
);
const DASHBOARD_PAGE = new URL(
  "../src/app/(workspace)/dashboard/page.tsx",
  import.meta.url,
);
const HOOK_PATH = new URL(
  "../src/components/dashboard/use-workspace-org-metrics.ts",
  import.meta.url,
);
const API_TYPES = new URL(
  "../src/lib/workspace/org-metrics-api.ts",
  import.meta.url,
);

describe("GET /api/workspace/org-metrics", () => {
  it("authenticates and returns org metrics plus member count", () => {
    const route = readFileSync(ROUTE_PATH, "utf8");
    assert.match(route, /export const dynamic = "force-dynamic"/);
    assert.match(route, /WORKSPACE_CASE_LIST_CACHE_HEADERS/);
    assert.match(route, /getSession\(\)/, "requires session");
    assert.match(route, /status:\s*401/, "401 when unauthenticated");
    assert.match(route, /loadWorkspaceOrgMetrics\(session\)/);
    assert.match(route, /orgMember\.count/, "includes org member count");
    assert.match(route, /orgMemberCount/, "JSON includes orgMemberCount field");
    assert.match(route, /loadWorkspaceAiSummary\(session\)/, "AI summary deferred");
    assert.match(route, /\.\.\.aiForClient/, "JSON spreads role-gated AI summary");
  });

  it("dashboard SSR does not block on org member count", () => {
    const page = readFileSync(DASHBOARD_PAGE, "utf8");
    assert.doesNotMatch(
      page,
      /orgMember\.count/,
      "org member count deferred to client API",
    );
    assert.doesNotMatch(page, /loadWorkspaceOrgMetrics/, "metrics deferred");
    assert.doesNotMatch(page, /getWorkspaceOnboarding/, "onboarding deferred");
    assert.doesNotMatch(page, /getWorkspaceSidebarContext/, "sidebar context via layout only");
    assert.doesNotMatch(
      page,
      /getAccessibleCaseCount/,
      "case counts deferred to workspace home API",
    );
    assert.doesNotMatch(page, /getWorkspaceHomeCaseRows/);
    assert.match(page, /DashboardHomeView/);
  });

  it("sidebar SSR does not load platform AI config", () => {
    const sidebar = readFileSync(
      new URL("../src/lib/workspace/get-workspace-context.ts", import.meta.url),
      "utf8",
    );
    assert.doesNotMatch(sidebar, /aiSetting/);
    assert.doesNotMatch(sidebar, /resolvePlatformAiConfig/);
    assert.doesNotMatch(sidebar, /getEffectivePlatformEnv/);
    assert.match(sidebar, /pickPrimaryCase/);
  });

  it("org-metrics API masks detailed AI labels for non-super-admins", () => {
    const route = readFileSync(ROUTE_PATH, "utf8");
    assert.match(route, /session\.isSuperAdmin/);
    assert.match(route, /aiForClient/);
    assert.match(route, /aiReady \? "Ready" : "Unavailable"/);
  });

  it("client hook validates API response shape", () => {
    const hook = readFileSync(HOOK_PATH, "utf8");
    assert.match(hook, /isWorkspaceOrgMetricsApiResponse/);
    assert.match(hook, /\/api\/workspace\/org-metrics/);
    const types = readFileSync(API_TYPES, "utf8");
    assert.match(types, /orgMemberCount/);
    assert.match(types, /aiReady/);
    assert.match(hook, /useWorkspaceAiSummary/);
  });
});