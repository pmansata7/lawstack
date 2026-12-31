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
const mattersPage = readFileSync(
  new URL("../src/app/(workspace)/dashboard/cases/page.tsx", import.meta.url),
  "utf8",
);

const middleware = readFileSync(
  new URL("../src/lib/supabase/middleware.ts", import.meta.url),
  "utf8",
);
const workspaceLayout = readFileSync(
  new URL("../src/app/(workspace)/layout.tsx", import.meta.url),
  "utf8",
);

describe("workspace home cases cache", () => {
  it("exports React cache-backed getWorkspaceHomeCaseRows", () => {
    assert.match(homeCases, /export const getWorkspaceHomeCaseRows = cache\(/);
    assert.match(homeCases, /DASHBOARD_HOME_CASES_LIMIT/);
    assert.match(homeCases, /workspaceHomeCaseInclude/);
  });

  it("middleware forwards x-pathname on the request for RSC headers()", () => {
    assert.match(middleware, /requestHeaders\.set\("x-pathname", pathname\)/);
    assert.match(middleware, /response\.headers\.set\("x-pathname", pathname\)/);
  });

  it("workspace layout defers sidebar Prisma on dashboard home and matters list", () => {
    assert.match(workspaceLayout, /isWorkspaceDashboardHomePath/);
    assert.match(workspaceLayout, /isWorkspaceMattersDirectoryPath/);
    assert.match(workspaceLayout, /deferSidebarCaseSummary/);
    assert.match(workspaceLayout, /deferCaseSummary=\{deferSidebarCaseSummary\}/);
  });

  it("exports slim sidebar loader and dashboard-home path gate", () => {
    assert.match(homeCases, /getWorkspaceSidebarRecentCases/);
    assert.match(homeCases, /isWorkspaceDashboardHomePath/);
    assert.match(homeCases, /getWorkspaceMattersDirectoryRows/);
    assert.match(homeCases, /isWorkspaceMattersDirectoryPath/);
    assert.match(sidebarCtx, /getWorkspaceSidebarRecentCases/);
    assert.doesNotMatch(sidebarCtx, /getWorkspaceMattersDirectoryRows/);
    assert.doesNotMatch(sidebarCtx, /prisma\.case\.findMany/);
    assert.doesNotMatch(dashboardPage, /getWorkspaceHomeCaseRows/);
    assert.match(dashboardPage, /DashboardHomeView/);
    assert.match(mattersPage, /MattersDirectoryView/);
    assert.doesNotMatch(mattersPage, /getWorkspaceMattersDirectoryRows/);
    assert.doesNotMatch(mattersPage, /prisma\.case/);
  });
});