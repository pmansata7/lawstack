import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const page = readFileSync(
  new URL(
    "../src/app/(workspace)/settings/integrations/page.tsx",
    import.meta.url,
  ),
  "utf8",
);
const panel = readFileSync(
  new URL("../src/components/settings/integrations-panel.tsx", import.meta.url),
  "utf8",
);

describe("settings integrations SSR defer", () => {
  it("integrations page does not load granola status on the server", () => {
    assert.doesNotMatch(page, /getUserGranolaStatus/);
    assert.doesNotMatch(page, /prisma/);
    assert.match(page, /IntegrationsPanel/);
  });

  it("panel fetches granola status when SSR props omitted", () => {
    assert.match(panel, /\/api\/settings\/integrations\/granola/);
    assert.match(panel, /fetchInitialStatus/);
  });
});