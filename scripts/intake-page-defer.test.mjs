import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const PAGE = new URL(
  "../src/app/(workspace)/dashboard/intake/page.tsx",
  import.meta.url,
);

describe("dashboard intake page SSR", () => {
  it("does not query organization or headers on the server", () => {
    const page = readFileSync(PAGE, "utf8");
    assert.doesNotMatch(page, /prisma\.organization/);
    assert.doesNotMatch(page, /from "next\/headers"/);
    assert.match(page, /IntakeFirmUrlLine/);
  });

  it("client hook uses authenticated fetch to org-intake API", () => {
    const hook = readFileSync(
      new URL(
        "../src/components/client-intake/use-firm-intake-public-url.ts",
        import.meta.url,
      ),
      "utf8",
    );
    assert.match(hook, /getAuthFetchHeaders/);
    assert.match(hook, /\/api\/settings\/org-intake/);
  });
});