import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

import { getVerifiedSupabaseClaims } from "../src/lib/supabase/verify-claims.ts";
import { sanitizeLoginRedirect } from "../src/lib/auth/login-redirect.ts";
import {
  consumePendingDashboardHomePrefetch,
  DASHBOARD_HOME_CACHE_TTL_MS,
  invalidateDashboardHomeCache,
  prefetchDashboardHome,
  readCachedDashboardHome,
  writeCachedDashboardHome,
} from "../src/lib/workspace/dashboard-home-cache.ts";

const root = process.cwd();
const read = (rel) => readFileSync(path.join(root, rel), "utf8");

describe("Sign-in flow end-to-end performance & security", () => {
  it("verify-claims uses supabase.auth.getClaims and returns verified user claims without calling getUser", async () => {
    let getClaimsCalls = 0;
    let getUserCalls = 0;

    const fakeSupabase = {
      auth: {
        async getClaims(jwt) {
          getClaimsCalls++;
          assert.equal(jwt, "fake-es256-jwt");
          return {
            data: {
              claims: {
                sub: "user-123",
                email: "counsel@firm.com",
                user_metadata: { org_name: "Acme Law" },
              },
            },
            error: null,
          };
        },
        async getUser() {
          getUserCalls++;
          return { data: { user: null }, error: null };
        },
      },
    };

    const user = await getVerifiedSupabaseClaims(
      fakeSupabase,
      "fake-es256-jwt",
    );
    assert.deepEqual(user, {
      id: "user-123",
      email: "counsel@firm.com",
      user_metadata: { org_name: "Acme Law" },
    });
    assert.equal(getClaimsCalls, 1);
    assert.equal(getUserCalls, 0);
  });

  it("verify-claims fails closed on invalid, expired, or missing-sub claims", async () => {
    const cases = [
      { data: null, error: new Error("Invalid JWT") },
      { data: { claims: {} }, error: null },
      { data: { claims: { sub: "" } }, error: null },
    ];
    for (const result of cases) {
      const fakeSupabase = {
        auth: {
          async getClaims() {
            return result;
          },
        },
      };
      const user = await getVerifiedSupabaseClaims(fakeSupabase, "bad-token");
      assert.equal(user, null);
    }
  });

  it("sanitizeLoginRedirect allows internal paths and blocks open-redirect payloads", () => {
    assert.equal(sanitizeLoginRedirect("/dashboard"), "/dashboard");
    assert.equal(
      sanitizeLoginRedirect("/cases/123?tab=facts#timeline"),
      "/cases/123?tab=facts#timeline",
    );
    assert.equal(sanitizeLoginRedirect("/invite/tok_123"), "/invite/tok_123");

    const malicious = [
      null,
      undefined,
      "",
      "   ",
      "//evil.example",
      "//evil.example/dashboard",
      "/\\evil.example",
      "/%2f%2fevil.example",
      "/%5cevil.example",
      "/dashboard%0d%0aSet-Cookie:%20a=b",
      "/%E0%A4%A",
      "https://evil.example/dashboard",
      "http://evil.example",
      "javascript:alert(1)",
      "///evil.example",
      "/dashboard\r\nSet-Cookie: a=b",
      "/dashboard\\evil",
    ];
    for (const payload of malicious) {
      assert.equal(
        sanitizeLoginRedirect(payload),
        "/dashboard",
        `Expected ${JSON.stringify(payload)} to fall back to /dashboard`,
      );
    }

    assert.match(
      read("src/app/auth/callback/route.ts"),
      /sanitizeLoginRedirect/,
      "auth/callback should share sanitizeLoginRedirect with /login",
    );
  });

  it("middleware, session, and getRequestUser verify JWTs locally via getVerifiedSupabaseClaims", () => {
    for (const rel of [
      "src/lib/supabase/middleware.ts",
      "src/lib/auth/session.ts",
      "src/lib/auth/get-request-user.ts",
    ]) {
      const src = read(rel);
      assert.match(
        src,
        /getVerifiedSupabaseClaims/,
        `${rel} should use getVerifiedSupabaseClaims`,
      );
      assert.doesNotMatch(
        src,
        /supabase\.auth\.getUser\(/,
        `${rel} should not call supabase.auth.getUser() on hot path`,
      );
    }
  });

  it("/login renders statically, sanitizes redirect, guards !data.session, lazy-loads Supabase, drops /api/auth/signup, and prefetches dashboard home", () => {
    const login = [
      read("src/app/login/page.tsx"),
      read("src/app/login/login-page-client.tsx"),
    ].join("\n");
    assert.doesNotMatch(login, /<Suspense\s+fallback=\{null\}>/);
    assert.doesNotMatch(login, /useSearchParams/);
    assert.doesNotMatch(login, /\/api\/auth\/signup/);
    assert.doesNotMatch(
      login,
      /^import\s+.*createSupabaseBrowserClient.*from\s+"@\/lib\/supabase\/client"/m,
    );
    assert.doesNotMatch(
      login,
      /^import\s+.*prefetchDashboardHome.*from\s+"@\/lib\/workspace\/dashboard-home-cache"/m,
    );
    assert.match(login, /import\("@\/lib\/supabase\/client"\)/);
    assert.match(login, /import\("@\/lib\/workspace\/dashboard-home-cache"\)/);
    assert.match(login, /sanitizeLoginRedirect/);
    assert.match(login, /if \(!data\.session\)/);
    assert.match(login, /prefetchDashboardHome/);
  });

  it("/signup renders statically without blank Suspense fallback and lazy-loads Supabase", () => {
    const signup = read("src/app/signup/page.tsx");
    assert.doesNotMatch(signup, /<Suspense\s+fallback=\{null\}>/);
    assert.doesNotMatch(signup, /useSearchParams/);
    assert.doesNotMatch(
      signup,
      /^import\s+.*createSupabaseBrowserClient.*from\s+"@\/lib\/supabase\/client"/m,
    );
    assert.match(signup, /import\("@\/lib\/supabase\/client"\)/);
  });

  it("root layout preconnects to Supabase origin using ReactDOM.preconnect", () => {
    const layout = read("src/app/layout.tsx");
    assert.match(layout, /import\s+\{\s*preconnect\s*\}\s+from\s+"react-dom"/);
    assert.match(layout, /preconnect\(supabaseOrigin/);
  });

  it("build-session-user guards against stale inflight writes and all org/member mutations invalidate the cache", () => {
    const src = read("src/lib/auth/build-session-user.ts");
    assert.match(src, /SESSION_USER_CACHE_TTL_MS/);
    assert.match(src, /cacheGeneration/);
    assert.match(src, /export function invalidateSessionUserCache/);
    assert.match(src, /export function invalidateSessionUserCacheForOrg/);
    assert.match(
      src,
      /invalidateSessionUserCacheForOrg[\s\S]*inflightSessionLookups\.clear\(\)/,
    );

    for (const rel of [
      "src/app/api/settings/members/[memberId]/route.ts",
      "src/app/api/settings/organization/route.ts",
      "src/app/api/admin/organizations/route.ts",
      "src/lib/auth/provision-organization.ts",
      "src/lib/auth/invitations.ts",
      "src/lib/auth/session-from-request.ts",
    ]) {
      assert.match(
        read(rel),
        /invalidateSessionUserCache/,
        `${rel} should invalidate SessionUser cache after org/member mutations`,
      );
    }
  });

  it("dashboard-home-cache skips error payloads, enforces consume-once prefetch, and expires stale entries", async () => {
    invalidateDashboardHomeCache();
    assert.equal(readCachedDashboardHome("org-1"), null);
    assert.equal(consumePendingDashboardHomePrefetch(), null);

    // Error payloads must never be cached
    writeCachedDashboardHome("org-1", {
      cases: [],
      totalCaseCount: 0,
      truncated: false,
      loadError: "Unauthorized",
    });
    assert.equal(readCachedDashboardHome("org-1"), null);

    const payload = {
      cases: [],
      totalCaseCount: 0,
      truncated: false,
      loadError: null,
    };
    writeCachedDashboardHome("org-1", payload);
    assert.deepEqual(readCachedDashboardHome("org-1"), payload);

    // Consume-once prefetch behavior with mocked window + fetch
    const origWindow = globalThis.window;
    const origFetch = globalThis.fetch;
    const origNow = Date.now;
    let fakeNow = 1_000_000;
    try {
      globalThis.window = {};
      Date.now = () => fakeNow;
      let fetchCalls = 0;
      globalThis.fetch = async (url, init) => {
        fetchCalls++;
        assert.equal(url, "/api/workspace/home");
        assert.equal(init.headers.Authorization, "Bearer tok-abc");
        return {
          ok: true,
          async json() {
            return { cases: [], totalCaseCount: 3, truncated: false };
          },
        };
      };

      prefetchDashboardHome("tok-abc");
      assert.equal(fetchCalls, 1);

      const first = consumePendingDashboardHomePrefetch();
      assert.ok(first, "first consume should return pending prefetch promise");
      assert.equal(
        consumePendingDashboardHomePrefetch(),
        null,
        "second consume must return null (consume-once)",
      );
      const resolved = await first;
      assert.deepEqual(resolved, {
        cases: [],
        totalCaseCount: 3,
        truncated: false,
        loadError: null,
      });

      // Expired pending prefetch must be dropped
      prefetchDashboardHome("tok-expired");
      fakeNow += DASHBOARD_HOME_CACHE_TTL_MS + 1;
      assert.equal(consumePendingDashboardHomePrefetch(), null);
    } finally {
      Date.now = origNow;
      globalThis.fetch = origFetch;
      if (origWindow === undefined) {
        delete globalThis.window;
      } else {
        globalThis.window = origWindow;
      }
      invalidateDashboardHomeCache();
    }
  });
});
