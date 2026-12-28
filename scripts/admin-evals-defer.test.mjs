import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const page = readFileSync(
  new URL("../src/app/(workspace)/admin/evals/page.tsx", import.meta.url),
  "utf8",
);
const view = readFileSync(
  new URL("../src/components/admin/admin-evals-view.tsx", import.meta.url),
  "utf8",
);
const api = readFileSync(
  new URL("../src/app/api/evals/route.ts", import.meta.url),
  "utf8",
);

describe("admin evals SSR defer", () => {
  it("evals page does not query prisma on the server", () => {
    assert.doesNotMatch(page, /prisma/);
    assert.match(page, /isSuperAdminSession/);
    assert.match(page, /AdminEvalsView/);
  });

  it("client view bootstraps from evals API", () => {
    assert.match(view, /\/api\/evals/);
    assert.match(view, /getAuthFetchHeaders/);
    assert.match(view, /AdminEvalsDashboardLazy/);
    assert.match(view, /initialRunId/);
  });

  it("evals API supports run query selection", () => {
    assert.match(api, /searchParams\.get\("run"\)/);
    assert.match(api, /getEvalRunDetailForOrg/);
    assert.match(api, /isSuperAdminSession/);
  });

  it("evals API deep-links runs outside the latest list window", () => {
    assert.match(api, /if \(requestedRunId\)/);
    assert.match(api, /if \(!latestRun && targetRunId\)/);
  });
});