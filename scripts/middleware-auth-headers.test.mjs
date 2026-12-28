import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  forwardMiddlewareAuthHeaders,
  readMiddlewareAuthHeaders,
  MIDDLEWARE_AUTH_EMAIL_HEADER,
  MIDDLEWARE_AUTH_USER_ID_HEADER,
  MIDDLEWARE_AUTH_SIG_HEADER,
} from "../src/lib/auth/middleware-auth-headers.ts";

describe("middleware auth header forwarding", () => {
  it("strips client spoofed headers then sets signed trusted user ids", () => {
    const prior = process.env.CRON_SECRET;
    process.env.CRON_SECRET = "test-middleware-auth-signing-key";
    try {
      const incoming = new Headers();
      incoming.set(MIDDLEWARE_AUTH_USER_ID_HEADER, "spoof");
      incoming.set(MIDDLEWARE_AUTH_EMAIL_HEADER, "evil@example.com");
      incoming.set(MIDDLEWARE_AUTH_SIG_HEADER, "bad");

      const forwarded = forwardMiddlewareAuthHeaders(incoming, {
        id: "user-1",
        email: "real@firm.com",
      });

      assert.equal(readMiddlewareAuthHeaders(forwarded)?.userId, "user-1");
      assert.equal(readMiddlewareAuthHeaders(forwarded)?.email, "real@firm.com");
      assert.equal(readMiddlewareAuthHeaders(incoming), null);
    } finally {
      if (prior === undefined) delete process.env.CRON_SECRET;
      else process.env.CRON_SECRET = prior;
    }
  });

  it("getSession prefers middleware headers before getUser", () => {
    const session = readFileSync(
      new URL("../src/lib/auth/session.ts", import.meta.url),
      "utf8",
    );
    assert.match(session, /readMiddlewareAuthHeaders/);
    assert.match(session, /buildSessionUserFromIds/);

    const middleware = readFileSync(
      new URL("../src/lib/supabase/middleware.ts", import.meta.url),
      "utf8",
    );
    assert.match(middleware, /forwardMiddlewareAuthHeaders/);
  });
});