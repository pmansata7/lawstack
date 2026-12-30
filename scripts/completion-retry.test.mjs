import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  getRetryableAiCompletionError,
  isPlatformAiBillingOrAuthError,
  isProviderRateLimitStyleError,
  withAiCompletionRetry,
} from "../src/lib/ai/completion-retry.ts";

describe("getRetryableAiCompletionError", () => {
  it("detects HTTP 429", () => {
    assert.equal(getRetryableAiCompletionError({ status: 429 }).retryable, true);
  });

  it("detects OpenAI rate_limit_error without status", () => {
    const err = { type: "rate_limit_error", message: "Rate limit reached" };
    assert.equal(isProviderRateLimitStyleError(err), true);
  });

  it("detects nested provider error payloads", () => {
    const err = {
      error: { type: "rate_limit_error", message: "limits" },
    };
    assert.equal(isProviderRateLimitStyleError(err), true);
  });

  it("ignores unrelated errors", () => {
    assert.equal(isProviderRateLimitStyleError(new Error("network down")), false);
  });

  it("does not treat insufficient_quota 429 as retryable rate limit", () => {
    const err = {
      status: 429,
      error: { type: "insufficient_quota", code: "insufficient_quota" },
    };
    assert.equal(isPlatformAiBillingOrAuthError(err), true);
    assert.equal(getRetryableAiCompletionError(err).retryable, false);
  });

  it("classifies nested-only credit_balance_exhausted as billing", () => {
    const err = {
      status: 429,
      error: {
        message: "You have no credits remaining.",
        type: "insufficient_quota",
        code: "credit_balance_exhausted",
      },
    };
    assert.equal(isPlatformAiBillingOrAuthError(err), true);
    assert.equal(getRetryableAiCompletionError(err).retryable, false);
  });

  it("does not retry OpenAI credit_balance_exhausted (real quota shape)", () => {
    const err = {
      status: 429,
      code: "credit_balance_exhausted",
      type: "insufficient_quota",
      message: "429 You have no credits remaining.",
      error: {
        message: "You have no credits remaining. Add credits to continue using the API",
        type: "insufficient_quota",
        code: "credit_balance_exhausted",
      },
    };
    assert.equal(isPlatformAiBillingOrAuthError(err), true);
    assert.equal(getRetryableAiCompletionError(err).retryable, false);
  });

  it("detects invalid API key (401)", () => {
    assert.equal(isPlatformAiBillingOrAuthError({ status: 401 }), true);
    assert.equal(getRetryableAiCompletionError({ status: 401 }).retryable, false);
  });
});

describe("withAiCompletionRetry", () => {
  it("retries retryable failures then succeeds", async () => {
    let attempts = 0;
    const result = await withAiCompletionRetry(
      async () => {
        attempts += 1;
        if (attempts < 2) {
          throw { status: 429 };
        }
        return "ok";
      },
      { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 5 },
    );
    assert.equal(result, "ok");
    assert.equal(attempts, 2);
  });

  it("throws after exhausting retries", async () => {
    await assert.rejects(
      () =>
        withAiCompletionRetry(async () => {
          throw { status: 503 };
        }, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 5 }),
      (err) => err && typeof err === "object" && err.status === 503,
    );
  });
});