import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  readMiddlewareAuthHeaders,
  MIDDLEWARE_AUTH_EMAIL_HEADER,
  MIDDLEWARE_AUTH_USER_ID_HEADER,
  MIDDLEWARE_AUTH_SIG_HEADER,
} from "../src/lib/auth/middleware-auth-headers.ts";
import { forwardMiddlewareAuthHeaders } from "../src/lib/auth/middleware-auth-forward-edge.ts";
import { signMiddlewareAuthPayload } from "../src/lib/auth/middleware-auth-hmac-node.ts";
import { signMiddlewareAuthPayloadAsync } from "../src/lib/auth/middleware-auth-hmac-edge.ts";

describe("middleware auth header forwarding", () => {
  it("strips client spoofed headers then sets signed trusted user ids", async () => {
    const prior = process.env.CRON_SECRET;
    process.env.CRON_SECRET = "test-middleware-auth-signing-key";
    try {
      const incoming = new Headers();
      incoming.set(MIDDLEWARE_AUTH_USER_ID_HEADER, "spoof");
      incoming.set(MIDDLEWARE_AUTH_EMAIL_HEADER, "evil@example.com");
      incoming.set(MIDDLEWARE_AUTH_SIG_HEADER, "bad");

      const forwarded = await forwardMiddlewareAuthHeaders(incoming, {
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

  it("edge and node signers produce the same signature", async () => {
    const prior = process.env.CRON_SECRET;
    process.env.CRON_SECRET = "test-middleware-auth-signing-key";
    try {
      const nodeSig = signMiddlewareAuthPayload("user-1", "real@firm.com");
      const edgeSig = await signMiddlewareAuthPayloadAsync(
        "user-1",
        "real@firm.com",
      );
      assert.equal(nodeSig, edgeSig);
    } finally {
      if (prior === undefined) delete process.env.CRON_SECRET;
      else process.env.CRON_SECRET = prior;
    }
  });

  it("omits auth headers when no signing secret is configured", async () => {
    const priorCron = process.env.CRON_SECRET;
    const priorLaw = process.env.LAWSTACK_MIDDLEWARE_AUTH_SECRET;
    delete process.env.CRON_SECRET;
    delete process.env.LAWSTACK_MIDDLEWARE_AUTH_SECRET;
    try {
      const forwarded = await forwardMiddlewareAuthHeaders(new Headers(), {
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

  it("clears auth headers when middleware forwards without a user", async () => {
    const prior = process.env.CRON_SECRET;
    process.env.CRON_SECRET = "test-middleware-auth-signing-key";
    try {
      const incoming = new Headers();
      incoming.set(MIDDLEWARE_AUTH_USER_ID_HEADER, "user-1");
      incoming.set(MIDDLEWARE_AUTH_EMAIL_HEADER, "real@firm.com");
      incoming.set(MIDDLEWARE_AUTH_SIG_HEADER, "sig");

      const forwarded = await forwardMiddlewareAuthHeaders(incoming, null);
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
    assert.match(middleware, /middleware-auth-forward-edge/);
    assert.doesNotMatch(middleware, /middleware-auth-headers/);
  });

  it("edge middleware stack does not import node:crypto auth module", () => {
    const edgeForward = readFileSync(
      new URL("../src/lib/auth/middleware-auth-forward-edge.ts", import.meta.url),
      "utf8",
    );
    assert.doesNotMatch(edgeForward, /node:crypto/);

    const edgeHmac = readFileSync(
      new URL("../src/lib/auth/middleware-auth-hmac-edge.ts", import.meta.url),
      "utf8",
    );
    assert.doesNotMatch(edgeHmac, /node:crypto/);
  });
});