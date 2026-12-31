import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const page = readFileSync(
  new URL("../src/app/(workspace)/dashboard/cases/page.tsx", import.meta.url),
  "utf8",
);
const view = readFileSync(
  new URL(
    "../src/components/dashboard/matters-directory-view.tsx",
    import.meta.url,
  ),
  "utf8",
);
const sidebarCtx = readFileSync(
  new URL("../src/lib/workspace/get-workspace-context.ts", import.meta.url),
  "utf8",
);
const mattersApi = readFileSync(
  new URL("../src/app/api/workspace/matters/route.ts", import.meta.url),
  "utf8",
);

describe("matters directory SSR defer", () => {
  it("cases page does not load matter rows on the server", () => {
    assert.doesNotMatch(page, /prisma/);
    assert.doesNotMatch(page, /getWorkspaceMattersDirectoryRows/);
    assert.doesNotMatch(page, /getAccessibleCaseCount/);
    assert.match(page, /MattersDirectoryView/);
  });

  it("client view loads directory from workspace matters API", () => {
    assert.match(view, /\/api\/workspace\/matters/);
    assert.match(view, /fetchWorkspaceAuthenticated/);
    assert.match(view, /CasesDirectoryLazy/);
  });

  it("matters API uses shared case-list helper", () => {
    assert.match(mattersApi, /getWorkspaceMattersDirectoryRows/);
    assert.match(mattersApi, /buildWorkspaceCaseListPayload/);
    assert.match(mattersApi, /force-dynamic/);
  });

  it("sidebar always uses slim recent cases loader", () => {
    assert.match(sidebarCtx, /getWorkspaceSidebarRecentCases/);
    assert.doesNotMatch(sidebarCtx, /getWorkspaceMattersDirectoryRows/);
  });
});