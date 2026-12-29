import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

describe("Middleware & auth flow performance invariants", () => {
  it("middleware omits /signup and fast-paths /auth/callback and cookie-less auth visits", () => {
    const matcherFile = readFileSync(
      new URL("../src/middleware.ts", import.meta.url),
      "utf8",
    );
    assert.doesNotMatch(matcherFile, /"\/signup"/);

    const mw = readFileSync(
      new URL("../src/lib/supabase/middleware.ts", import.meta.url),
      "utf8",
    );
    assert.match(mw, /pathname === "\/auth\/callback"/);
    assert.match(mw, /startsWith\("sb-"\)/);
  });

  it("auth callback reuses exchanged user and provisionOrganization uses atomic nested write + after()", () => {
    const callback = readFileSync(
      new URL("../src/app/auth/callback/route.ts", import.meta.url),
      "utf8",
    );
    assert.match(
      callback,
      /provisionOrgForAuthenticatedUser\(supabase,\s*authenticatedUser\)/,
    );

    const provision = readFileSync(
      new URL("../src/lib/auth/provision-organization.ts", import.meta.url),
      "utf8",
    );
    assert.match(provision, /members:\s*\{\s*create:/);
    assert.match(provision, /after\(/);
  });

  it("invite page runs invitation lookup and getUser in parallel", () => {
    const invitePage = readFileSync(
      new URL("../src/app/invite/[token]/page.tsx", import.meta.url),
      "utf8",
    );
    assert.match(invitePage, /Promise\.all\(/);
  });
});
