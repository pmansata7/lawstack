import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const page = readFileSync(
  new URL("../src/app/(workspace)/dashboard/page.tsx", import.meta.url),
  "utf8",
);
const view = readFileSync(
  new URL(
    "../src/components/dashboard/dashboard-home-view.tsx",
    import.meta.url,
  ),
  "utf8",
);
const sidebarCtx = readFileSync(
  new URL("../src/lib/workspace/get-workspace-context.ts", import.meta.url),
  "utf8",
);
const homeApi = readFileSync(
  new URL("../src/app/api/workspace/home/route.ts", import.meta.url),
  "utf8",
);

describe("dashboard home SSR defer", () => {
  it("dashboard page does not load case rows on the server", () => {
    assert.doesNotMatch(page, /prisma/);
    assert.doesNotMatch(page, /getWorkspaceHomeCaseRows/);
    assert.doesNotMatch(page, /getAccessibleCaseCount/);
    assert.match(page, /DashboardHomeView/);
  });

  it("client view loads home payload from workspace API", () => {
    assert.match(view, /\/api\/workspace\/home/);
    assert.match(view, /getAuthFetchHeaders/);
    assert.match(view, /SignedInLandingLazy/);
  });

  it("workspace home API uses cache-backed home case rows", () => {
    assert.match(homeApi, /getWorkspaceHomeCaseRows/);
    assert.match(homeApi, /getAccessibleCaseCount/);
    assert.match(homeApi, /serializeWorkspaceHomeCaseRow/);
  });

  it("sidebar on dashboard home uses slim recent cases only", () => {
    assert.doesNotMatch(sidebarCtx, /getWorkspaceHomeCaseRows/);
    assert.match(sidebarCtx, /getWorkspaceSidebarRecentCases/);
  });
});