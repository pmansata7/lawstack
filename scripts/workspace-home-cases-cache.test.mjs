import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const homeCases = readFileSync(
  new URL("../src/lib/workspace/workspace-home-cases.ts", import.meta.url),
  "utf8",
);
const sidebarCtx = readFileSync(
  new URL("../src/lib/workspace/get-workspace-context.ts", import.meta.url),
  "utf8",
);
const dashboardPage = readFileSync(
  new URL("../src/app/(workspace)/dashboard/page.tsx", import.meta.url),
  "utf8",
);

describe("workspace home cases cache", () => {
  it("exports React cache-backed getWorkspaceHomeCaseRows", () => {
    assert.match(homeCases, /export const getWorkspaceHomeCaseRows = cache\(/);
    assert.match(homeCases, /DASHBOARD_HOME_CASES_LIMIT/);
    assert.match(homeCases, /workspaceHomeCaseInclude/);
  });

  it("exports slim sidebar loader and dashboard-home path gate", () => {
    assert.match(homeCases, /getWorkspaceSidebarRecentCases/);
    assert.match(homeCases, /isWorkspaceDashboardHomePath/);
    assert.match(sidebarCtx, /getWorkspaceHomeCaseRows/);
    assert.match(sidebarCtx, /getWorkspaceSidebarRecentCases/);
    assert.match(sidebarCtx, /isWorkspaceDashboardHomePath/);
    assert.doesNotMatch(sidebarCtx, /prisma\.case\.findMany/);
    assert.match(dashboardPage, /getWorkspaceHomeCaseRows/);
    assert.doesNotMatch(dashboardPage, /prisma\.case/);
  });
});