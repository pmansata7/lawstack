import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

import { getVerifiedSupabaseClaims } from "../src/lib/supabase/verify-claims.ts";
import {
  consumePendingDashboardHomePrefetch,
  invalidateDashboardHomeCache,
  readCachedDashboardHome,
  writeCachedDashboardHome,
} from "../src/lib/workspace/dashboard-home-cache.ts";

const root = process.cwd();
const read = (rel) => readFileSync(path.join(root, rel), "utf8");

describe("Sign-in flow end-to-end performance", () => {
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

  it("verify-claims returns null on invalid or missing claims", async () => {
    const fakeSupabase = {
      auth: {
        async getClaims() {
          return { data: null, error: new Error("Invalid JWT") };
        },
      },
    };
    const user = await getVerifiedSupabaseClaims(fakeSupabase, "bad-token");
    assert.equal(user, null);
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

  it("/login renders statically without blank Suspense fallback, lazy-loads Supabase, drops blocking /api/auth/signup, and prefetches dashboard home", () => {
    const login = read("src/app/login/page.tsx");
    assert.doesNotMatch(login, /<Suspense\s+fallback=\{null\}>/);
    assert.doesNotMatch(login, /useSearchParams/);
    assert.doesNotMatch(login, /\/api\/auth\/signup/);
    assert.doesNotMatch(
      login,
      /^import\s+.*createSupabaseBrowserClient.*from\s+"@\/lib\/supabase\/client"/m,
    );
    assert.match(login, /import\("@\/lib\/supabase\/client"\)/);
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

  it("root layout includes preconnect link for Supabase origin", () => {
    const layout = read("src/app/layout.tsx");
    assert.match(layout, /rel="preconnect"/);
    assert.match(layout, /supabaseOrigin/);
  });

  it("build-session-user caches SessionUser with TTL and exports invalidators", () => {
    const src = read("src/lib/auth/build-session-user.ts");
    assert.match(src, /SESSION_USER_CACHE_TTL_MS/);
    assert.match(src, /export function invalidateSessionUserCache/);
    assert.match(src, /export function invalidateSessionUserCacheForOrg/);
  });

  it("dashboard-home-cache stores, reads, and invalidates cached payloads cleanly", () => {
    invalidateDashboardHomeCache();
    assert.equal(readCachedDashboardHome("org-1"), null);
    assert.equal(consumePendingDashboardHomePrefetch(), null);

    const payload = {
      cases: [],
      totalCaseCount: 0,
      truncated: false,
      loadError: null,
    };
    writeCachedDashboardHome("org-1", payload);
    assert.deepEqual(readCachedDashboardHome("org-1"), payload);

    invalidateDashboardHomeCache("org-1");
    assert.equal(readCachedDashboardHome("org-1"), null);
  });
});
