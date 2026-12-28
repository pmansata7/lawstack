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

  it("omits auth headers when no signing secret is configured", () => {
    const priorCron = process.env.CRON_SECRET;
    const priorLaw = process.env.LAWSTACK_MIDDLEWARE_AUTH_SECRET;
    delete process.env.CRON_SECRET;
    delete process.env.LAWSTACK_MIDDLEWARE_AUTH_SECRET;
    try {
      const forwarded = forwardMiddlewareAuthHeaders(new Headers(), {
        id: "user-1",
        email: "real@firm.com",
      });
      assert.equal(readMiddlewareAuthHeaders(forwarded), null);
    } finally {
      if (priorCron === undefined) delete process.env.CRON_SECRET;
      else process.env.CRON_SECRET = priorCron;
      if (priorLaw === undefined) delete process.env.LAWSTACK_MIDDLEWARE_AUTH_SECRET;
      else process.env.LAWSTACK_MIDDLEWARE_AUTH_SECRET = priorLaw;
    }
  });

  it("rejects spoofed headers when signature does not verify", () => {
    const prior = process.env.CRON_SECRET;
    process.env.CRON_SECRET = "test-middleware-auth-signing-key";
    try {
      const spoofed = new Headers();
      spoofed.set(MIDDLEWARE_AUTH_USER_ID_HEADER, "user-1");
      spoofed.set(MIDDLEWARE_AUTH_EMAIL_HEADER, "evil@example.com");
      spoofed.set(MIDDLEWARE_AUTH_SIG_HEADER, "not-a-valid-signature");
      assert.equal(readMiddlewareAuthHeaders(spoofed), null);
    } finally {
      if (prior === undefined) delete process.env.CRON_SECRET;
      else process.env.CRON_SECRET = prior;
    }
  });

  it("clears auth headers when middleware forwards without a user", () => {
    const prior = process.env.CRON_SECRET;
    process.env.CRON_SECRET = "test-middleware-auth-signing-key";
    try {
      const incoming = new Headers();
      incoming.set(MIDDLEWARE_AUTH_USER_ID_HEADER, "user-1");
      incoming.set(MIDDLEWARE_AUTH_EMAIL_HEADER, "real@firm.com");
      incoming.set(MIDDLEWARE_AUTH_SIG_HEADER, "sig");

      const forwarded = forwardMiddlewareAuthHeaders(incoming, null);
      assert.equal(forwarded.get(MIDDLEWARE_AUTH_USER_ID_HEADER), null);
      assert.equal(forwarded.get(MIDDLEWARE_AUTH_EMAIL_HEADER), null);
      assert.equal(forwarded.get(MIDDLEWARE_AUTH_SIG_HEADER), null);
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