import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const page = readFileSync(
  new URL("../src/app/(workspace)/settings/analytics/page.tsx", import.meta.url),
  "utf8",
);
const dashboard = readFileSync(
  new URL("../src/components/settings/analytics-dashboard.tsx", import.meta.url),
  "utf8",
);

describe("settings analytics SSR defer", () => {
  it("analytics page does not load org summary on the server", () => {
    assert.doesNotMatch(page, /loadOrgAnalyticsSummary/);
    assert.match(page, /AnalyticsDashboard/);
    assert.doesNotMatch(page, /initialSummary/);
  });

  it("analytics dashboard loads via API when no initial summary", () => {
    assert.match(dashboard, /\/api\/analytics\/summary/);
    assert.match(dashboard, /initialSummary/);
  });
});