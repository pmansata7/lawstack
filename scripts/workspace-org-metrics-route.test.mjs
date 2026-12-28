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
    assert.match(route, /getSession\(\)/, "requires session");
    assert.match(route, /status:\s*401/, "401 when unauthenticated");
    assert.match(route, /loadWorkspaceOrgMetrics\(session\)/);
    assert.match(route, /orgMember\.count/, "includes org member count");
    assert.match(route, /orgMemberCount/, "JSON includes orgMemberCount field");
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
  });

  it("client hook validates API response shape", () => {
    const hook = readFileSync(HOOK_PATH, "utf8");
    assert.match(hook, /isWorkspaceOrgMetricsApiResponse/);
    assert.match(hook, /\/api\/workspace\/org-metrics/);
    const types = readFileSync(API_TYPES, "utf8");
    assert.match(types, /orgMemberCount/);
  });
});