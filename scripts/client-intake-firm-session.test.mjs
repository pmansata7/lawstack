import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const START_PAGE_PATH = new URL("../src/app/start/[slug]/page.tsx", import.meta.url);
const FIRM_INTAKE_ROUTE_PATH = new URL(
  "../src/app/api/public/firm-intake/[slug]/route.ts",
  import.meta.url,
);

describe("public firm intake /start/[slug] session flow", () => {
  it("does not mutate cookies or create sessions inside the Server Component page", () => {
    const source = readFileSync(START_PAGE_PATH, "utf8");
    assert.doesNotMatch(
      source,
      /\bcookies\s*\(/,
      "/start/[slug]/page.tsx should not call cookies() directly to mutate cookies",
    );
    assert.doesNotMatch(
      source,
      /\.set\s*\(/,
      "/start/[slug]/page.tsx must not call cookie.set() in a Server Component",
    );
    assert.doesNotMatch(
      source,
      /resolveFirmIntakeTokenForOrg/,
      "/start/[slug]/page.tsx must be read-only on GET and delegate creation to POST",
    );
    assert.match(source, /findUsableFirmIntakeTokenForOrg/);
    assert.match(source, /FirmIntakeSessionLoader/);
  });

  it("handles session creation and httpOnly cookie setting in the POST Route Handler", () => {
    const source = readFileSync(FIRM_INTAKE_ROUTE_PATH, "utf8");
    assert.match(source, /export async function POST\s*\(/);
    assert.match(source, /resolveFirmIntakeTokenForOrg/);
    assert.match(source, /response\.cookies\.set\s*\(\s*FIRM_INTAKE_COOKIE/);
    assert.match(source, /Cache-Control.*no-store/);
  });
});
