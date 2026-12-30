import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  classifyPublicIntakeTurnError,
  isRetryableIntakePersistenceError,
} from "../src/lib/client-intake/public-turn-errors.ts";

describe("classifyPublicIntakeTurnError", () => {
  it("maps JSON parse failures to 502", () => {
    const out = classifyPublicIntakeTurnError(new SyntaxError("Unexpected token"));
    assert.equal(out?.status, 502);
    assert.match(out?.error ?? "", /try again/i);
  });

  it("maps empty model responses to 502", () => {
    const out = classifyPublicIntakeTurnError(
      new Error("Model returned an empty response."),
    );
    assert.equal(out?.status, 502);
  });

  it("maps provider rate limits to 429", () => {
    const out = classifyPublicIntakeTurnError({ status: 429, message: "rate limit" });
    assert.equal(out?.status, 429);
  });

  it("maps insufficient_quota to platform AI message, not busy", () => {
    const out = classifyPublicIntakeTurnError({
      status: 429,
      error: { code: "insufficient_quota", type: "insufficient_quota" },
    });
    assert.equal(out?.status, 503);
    assert.match(out?.error ?? "", /platform AI|credits|Super Admin/i);
    assert.doesNotMatch(out?.error ?? "", /busy/i);
  });

  it("maps credit_balance_exhausted to platform AI message, not busy", () => {
    const out = classifyPublicIntakeTurnError({
      status: 429,
      code: "credit_balance_exhausted",
      type: "insufficient_quota",
      message: "You have no credits remaining.",
    });
    assert.equal(out?.status, 503);
    assert.match(out?.error ?? "", /platform AI|credits|Super Admin/i);
    assert.doesNotMatch(out?.error ?? "", /busy/i);
  });

  it("maps 402 payment required to platform AI message", () => {
    const out = classifyPublicIntakeTurnError({ status: 402 });
    assert.equal(out?.status, 503);
    assert.match(out?.error ?? "", /platform AI/i);
  });

  it("maps OpenAI-style rate_limit_error without status to 429", () => {
    const out = classifyPublicIntakeTurnError({
      type: "rate_limit_error",
      message: "Rate limit reached for requests",
    });
    assert.equal(out?.status, 429);
    assert.match(out?.error ?? "", /busy/i);
  });

  it("maps retryable Prisma connection errors to 502", () => {
    assert.equal(isRetryableIntakePersistenceError({ code: "P1001" }), true);
    assert.equal(isRetryableIntakePersistenceError({ code: "P2002" }), false);
    const out = classifyPublicIntakeTurnError({ code: "P1001" });
    assert.equal(out?.status, 502);
    assert.match(out?.error ?? "", /save/i);
  });
});