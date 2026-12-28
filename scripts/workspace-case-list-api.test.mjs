import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const helper = readFileSync(
  new URL(
    "../src/lib/workspace/workspace-case-list-response.ts",
    import.meta.url,
  ),
  "utf8",
);
const homeRoute = readFileSync(
  new URL("../src/app/api/workspace/home/route.ts", import.meta.url),
  "utf8",
);
const mattersRoute = readFileSync(
  new URL("../src/app/api/workspace/matters/route.ts", import.meta.url),
  "utf8",
);

describe("workspace case list APIs", () => {
  it("shared helper builds scoped payload from session loaders", () => {
    assert.match(helper, /buildWorkspaceCaseListPayload/);
    assert.match(helper, /getAccessibleCaseCount/);
    assert.match(helper, /serializeWorkspaceHomeCaseRow/);
    assert.match(helper, /private, no-store/);
  });

  it("home and matters routes are force-dynamic and no-store", () => {
    for (const route of [homeRoute, mattersRoute]) {
      assert.match(route, /export const dynamic = "force-dynamic"/);
      assert.match(route, /WORKSPACE_CASE_LIST_CACHE_HEADERS/);
      assert.match(route, /buildWorkspaceCaseListPayload/);
    }
    assert.match(homeRoute, /getWorkspaceHomeCaseRows/);
    assert.match(mattersRoute, /getWorkspaceMattersDirectoryRows/);
  });
});