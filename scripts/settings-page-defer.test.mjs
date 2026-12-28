import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const page = readFileSync(
  new URL("../src/app/(workspace)/settings/page.tsx", import.meta.url),
  "utf8",
);
const view = readFileSync(
  new URL("../src/components/settings/settings-organization-view.tsx", import.meta.url),
  "utf8",
);

describe("settings page SSR defer", () => {
  it("settings page does not query prisma on the server", () => {
    assert.doesNotMatch(page, /prisma/);
    assert.match(page, /SettingsOrganizationView/);
    assert.match(page, /session\.orgName/);
  });

  it("client view loads org details from settings API", () => {
    assert.match(view, /\/api\/settings\/organization/);
    assert.match(view, /getAuthFetchHeaders/);
    assert.match(view, /OrgPublicIntakeSettings/);
  });
});