import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  invalidateDashboardHomeCache,
  readCachedDashboardHome,
  subscribeDashboardHomeInvalidation,
  writeCachedDashboardHome,
} from "../src/lib/workspace/dashboard-home-cache.ts";

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

describe("case deletion automatic refresh", () => {
  it("dashboard-home-cache notifies subscribers with deletedCaseId and honors notify: false", () => {
    invalidateDashboardHomeCache(undefined, { notify: false });
    const events = [];
    const unsubscribe = subscribeDashboardHomeInvalidation((event) => {
      events.push(event);
    });

    try {
      writeCachedDashboardHome("org-1", {
        cases: [],
        totalCaseCount: 2,
        truncated: false,
        loadError: null,
      });
      assert.ok(readCachedDashboardHome("org-1"));

      invalidateDashboardHomeCache(undefined, { deletedCaseId: "case-42" });
      assert.equal(readCachedDashboardHome("org-1"), null);
      assert.deepEqual(events, [{ orgId: undefined, deletedCaseId: "case-42" }]);

      writeCachedDashboardHome("org-1", {
        cases: [],
        totalCaseCount: 1,
        truncated: false,
        loadError: null,
      });
      invalidateDashboardHomeCache(undefined, { notify: false });
      assert.equal(readCachedDashboardHome("org-1"), null);
      assert.equal(events.length, 1, "notify: false should not fire listeners");
    } finally {
      unsubscribe();
    }

    invalidateDashboardHomeCache(undefined, { deletedCaseId: "case-99" });
    assert.equal(events.length, 1, "unsubscribed listener should not fire");
  });

  it("DeleteCaseDialog invalidates caches with deletedCaseId and refreshes in place for cards", () => {
    const dialog = read("src/components/cases/delete-case-dialog.tsx");
    const card = read("src/components/dashboard/case-card.tsx");

    assert.match(
      dialog,
      /invalidateDashboardHomeCache\(undefined,\s*\{\s*deletedCaseId:\s*caseId\s*\}\)/,
    );
    assert.match(
      dialog,
      /invalidateMattersDirectoryCache\(\{\s*deletedCaseId:\s*caseId\s*\}\)/,
    );
    assert.match(dialog, /invalidateWorkspaceOrgMetrics\(\)/);
    assert.match(dialog, /if\s*\(redirectTo\s*&&\s*pathname\s*!==\s*redirectTo\)/);
    assert.match(dialog, /router\.refresh\(\)/);
    assert.match(card, /redirectTo=\{null\}/);
  });

  it("DashboardHomeView and MattersDirectoryView optimistically remove deleted cases and refetch no-store", () => {
    const homeView = read("src/components/dashboard/dashboard-home-view.tsx");
    const mattersView = read(
      "src/components/dashboard/matters-directory-view.tsx",
    );

    assert.match(homeView, /subscribeDashboardHomeInvalidation/);
    assert.match(homeView, /item\.id !== deletedCaseId/);
    assert.match(homeView, /fetchWorkspaceAuthenticated/);
    assert.match(homeView, /\[orgId,\s*refreshToken\]/);

    assert.match(mattersView, /subscribeMattersDirectoryInvalidation/);
    assert.match(mattersView, /item\.id !== deletedCaseId/);
    assert.match(mattersView, /fetchWorkspaceAuthenticated/);
    assert.match(mattersView, /\[orgName,\s*refreshToken\]/);
  });

  it("useWorkspaceOrgMetrics re-fetches on invalidation and guards stale inflight responses", () => {
    const metricsHook = read(
      "src/components/dashboard/use-workspace-org-metrics.ts",
    );

    assert.match(metricsHook, /subscribeWorkspaceOrgMetricsInvalidation/);
    assert.match(metricsHook, /cacheGeneration/);
    assert.match(metricsHook, /cache:\s*"no-store"/);
    assert.match(metricsHook, /\[orgId,\s*refreshToken\]/);
  });
});
