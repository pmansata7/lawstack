import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const read = (rel) =>
  readFileSync(new URL(rel, import.meta.url), "utf8");

describe("dashboard load performance", () => {
  it("workspace authenticated fetch races cookie session with Bearer headers", () => {
    const mod = read("../src/lib/workspace/workspace-authenticated-fetch.ts");
    assert.match(mod, /Promise\.all\(/);
    assert.match(mod, /getAuthFetchHeaders/);
    assert.match(mod, /firstResponse\.status !== 401/);
  });

  it("org-metrics hooks defer background refetch until idle", () => {
    const hooks = read(
      "../src/components/dashboard/use-workspace-org-metrics.ts",
    );
    assert.match(hooks, /requestIdleCallback/);
    assert.match(hooks, /scheduleDeferredWorkspaceMetricsFetch/);
  });

  it("sidebar hydrates deferred case summary from client list caches", () => {
    const sidebar = read("../src/components/dashboard/sidebar.tsx");
    assert.match(sidebar, /deferCaseSummary/);
    assert.match(sidebar, /useWorkspaceSidebarClientHints/);
    const loader = read(
      "../src/components/dashboard/workspace-sidebar-loader.tsx",
    );
    assert.match(loader, /deferCaseSummary/);
    assert.match(loader, /if \(!deferCaseSummary\)/);
  });
});