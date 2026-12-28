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

  it("sidebar and dashboard share the same loader (one DB round-trip on /dashboard)", () => {
    assert.match(sidebarCtx, /getWorkspaceHomeCaseRows/);
    assert.doesNotMatch(sidebarCtx, /prisma\.case\.findMany/);
    assert.match(dashboardPage, /getWorkspaceHomeCaseRows/);
    assert.doesNotMatch(dashboardPage, /prisma\.case/);
  });
});