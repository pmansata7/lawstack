import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const sidebar = readFileSync(
  new URL("../src/components/dashboard/sidebar.tsx", import.meta.url),
  "utf8",
);

const middleware = readFileSync(
  new URL("../src/lib/supabase/middleware.ts", import.meta.url),
  "utf8",
);

describe("dashboard home sidebar & root redirect", () => {
  it("hides the Continue matter CTA in the left rail only on /dashboard", () => {
    assert.match(
      sidebar,
      /const isDashboardHome =\s*pathname === "\/dashboard" \|\| pathname === "\/dashboard\/";/,
    );
    assert.match(
      sidebar,
      /\{resolvedLatestCase && !isDashboardHome && \(\s*<nav aria-label="Continue matter"/,
    );
  });

  it("redirects signed-in users visiting / to /dashboard while skipping auth for anonymous / visits", () => {
    assert.match(
      middleware,
      /if \(\(pathname === "\/" \|\| authPaths\.includes\(pathname\)\) && !hasSupabaseCookie\)/,
    );
    assert.match(
      middleware,
      /if \(user && \(pathname === "\/" \|\| authPaths\.includes\(pathname\)\)\)/,
    );
  });
});
