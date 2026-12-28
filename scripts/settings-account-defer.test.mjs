import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const page = readFileSync(
  new URL("../src/app/(workspace)/settings/account/page.tsx", import.meta.url),
  "utf8",
);
const view = readFileSync(
  new URL("../src/components/settings/account-settings-view.tsx", import.meta.url),
  "utf8",
);

describe("settings account SSR defer", () => {
  it("account page avoids server onboarding and granola loaders", () => {
    assert.doesNotMatch(page, /getWorkspaceOnboarding/);
    assert.doesNotMatch(page, /getUserGranolaStatus/);
    assert.doesNotMatch(page, /prisma/);
    assert.match(page, /AccountSettingsView/);
  });

  it("client view loads onboarding and granola from APIs", () => {
    assert.match(view, /\/api\/onboarding/);
    assert.match(view, /\/api\/settings\/integrations\/granola/);
    assert.match(view, /getAuthFetchHeaders/);
  });
});