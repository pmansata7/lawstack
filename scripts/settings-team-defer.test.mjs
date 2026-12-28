import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const page = readFileSync(
  new URL("../src/app/(workspace)/settings/team/page.tsx", import.meta.url),
  "utf8",
);
const view = readFileSync(
  new URL("../src/components/settings/team-settings-view.tsx", import.meta.url),
  "utf8",
);

describe("settings team SSR defer", () => {
  it("team page does not query prisma on the server", () => {
    assert.doesNotMatch(page, /prisma/);
    assert.match(page, /TeamSettingsView/);
  });

  it("client view loads members and invitations from settings APIs", () => {
    assert.match(view, /\/api\/settings\/members/);
    assert.match(view, /\/api\/settings\/invitations/);
    assert.match(view, /getAuthFetchHeaders/);
    assert.match(view, /TeamAccessPanel/);
  });
});