import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const page = readFileSync(
  new URL("../src/app/(workspace)/settings/templates/page.tsx", import.meta.url),
  "utf8",
);
const form = readFileSync(
  new URL("../src/components/settings/firm-templates-form.tsx", import.meta.url),
  "utf8",
);

describe("settings templates SSR defer", () => {
  it("templates page does not query prisma on the server", () => {
    assert.doesNotMatch(page, /prisma/);
    assert.match(page, /FirmTemplatesForm/);
    assert.doesNotMatch(page, /initialTemplates/);
  });

  it("firm templates form loads via API when no initial data", () => {
    assert.match(form, /\/api\/firm-templates/);
    assert.match(form, /initialTemplates === undefined/);
    assert.match(form, /initialCanEdit \?\? false/);
  });
});