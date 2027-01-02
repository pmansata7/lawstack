/** Shared user-facing copy when intake AI or route throttling blocks a turn. */
export const PUBLIC_INTAKE_BUSY_MESSAGE =
  "Intake is busy right now. Please wait a moment and try again.";

export type RetryableAiErrorInfo = {
  retryable: boolean;
  retryAfterMs?: number;
};

function asRecord(error: unknown): Record<string, unknown> | null {
  if (!error || typeof error !== "object") return null;
  return error as Record<string, unknown>;
}

const PLATFORM_AI_BILLING_AUTH_CODES = new Set([
  "insufficient_quota",
  "credit_balance_exhausted",
  "billing_not_active",
  "account_deactivated",
  "invalid_api_key",
  "authentication_error",
  "permission_error",
]);

/**
 * Billing, auth, or credential failures that should not retry or show generic "busy" copy.
 */
export function isPlatformAiBillingOrAuthError(error: unknown): boolean {
  const rec = asRecord(error);
  if (!rec) return false;

  const status = rec.status ?? rec.statusCode;
  const statusNum =
    typeof status === "number"
      ? status
      : typeof status === "string"
        ? Number(status)
        : NaN;
  if (statusNum === 401 || statusNum === 402) {
    return true;
  }

  const code = String(rec.code ?? "").toLowerCase();
  const type = String(rec.type ?? "").toLowerCase();
  if (PLATFORM_AI_BILLING_AUTH_CODES.has(code) || PLATFORM_AI_BILLING_AUTH_CODES.has(type)) {
    return true;
  }

  const message = String(
    rec.message ?? (error instanceof Error ? error.message : ""),
  ).toLowerCase();
  if (
    message.includes("insufficient_quota") ||
    message.includes("incorrect api key") ||
    message.includes("invalid api key") ||
    message.includes("exceeded your current quota") ||
    message.includes("no credits remaining") ||
    message.includes("credit balance")
  ) {
    return true;
  }

  const nested = rec.error;
  if (nested) {
    return isPlatformAiBillingOrAuthError(nested);
  }
  const cause = rec.cause;
  if (cause) {
    return isPlatformAiBillingOrAuthError(cause);
  }

  return false;
}

function parseRetryAfterMs(value: unknown): number | undefined {
  if (value === undefined || value === null) return undefined;
  const raw = String(value).trim();
  if (!raw) return undefined;
  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(Math.ceil(seconds * 1000), 60_000);
  }
  const dateMs = Date.parse(raw);
  if (Number.isFinite(dateMs)) {
    return Math.min(Math.max(dateMs - Date.now(), 0), 60_000);
  }
  return undefined;
}

function headerRetryAfterMs(error: Record<string, unknown>): number | undefined {
  const headers = error.headers;
  if (!headers || typeof headers !== "object") return undefined;
  const get =
    "get" in headers && typeof (headers as { get: unknown }).get === "function"
      ? ((headers as { get: (name: string) => unknown }).get.bind(headers) as (
          name: string,
        ) => unknown)
      : null;
  if (get) {
    return parseRetryAfterMs(get("retry-after"));
  }
  if ("retry-after" in headers) {
    return parseRetryAfterMs((headers as { "retry-after"?: unknown })["retry-after"]);
  }
  return undefined;
}

/**
 * Detects provider rate limits, overload, and transient upstream unavailability.
 */
export function getRetryableAiCompletionError(
  error: unknown,
): RetryableAiErrorInfo {
  if (isPlatformAiBillingOrAuthError(error)) {
    return { retryable: false };
  }

  const rec = asRecord(error);
  if (!rec) {
    return { retryable: false };
  }

  const status = rec.status ?? rec.statusCode;
  const statusNum =
    typeof status === "number"
      ? status
      : typeof status === "string"
        ? Number(status)
        : NaN;

  if (statusNum === 429 || statusNum === 503 || statusNum === 529) {
    return {
      retryable: true,
      retryAfterMs: headerRetryAfterMs(rec) ?? (statusNum === 429 ? 2000 : 1500),
    };
  }

  const type = String(rec.type ?? rec.code ?? "").toLowerCase();
  if (
    type === "rate_limit_error" ||
    type === "overloaded_error" ||
    type === "throttlingexception" ||
    type === "too_many_requests"
  ) {
    return {
      retryable: true,
      retryAfterMs: headerRetryAfterMs(rec) ?? 2000,
    };
  }

  const message = String(rec.message ?? (error instanceof Error ? error.message : "")).toLowerCase();
  if (
    message.includes("rate_limit") ||
    message.includes("rate limit") ||
    message.includes("too many requests") ||
    message.includes("overloaded") ||
    message.includes("temporarily unavailable")
  ) {
    return {
      retryable: true,
      retryAfterMs: headerRetryAfterMs(rec) ?? 2000,
    };
  }

  const nested = rec.error;
  if (nested && typeof nested === "object") {
    const nestedInfo = getRetryableAiCompletionError(nested);
    if (nestedInfo.retryable) return nestedInfo;
  }

  const cause = rec.cause;
  if (cause) {
    const causeInfo = getRetryableAiCompletionError(cause);
    if (causeInfo.retryable) return causeInfo;
  }

  return { retryable: false };
}

export function isRetryableAiCompletionError(error: unknown): boolean {
  return getRetryableAiCompletionError(error).retryable;
}

export function isProviderRateLimitStyleError(error: unknown): boolean {
  return getRetryableAiCompletionError(error).retryable;
}

export function isAbortLikeError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const rec = error as { name?: unknown; code?: unknown };
  return (
    rec.name === "AbortError" ||
    rec.name === "APIUserAbortError" ||
    rec.code === "ABORT_ERR"
  );
}

function createAbortError(signal?: AbortSignal): Error {
  if (signal?.reason instanceof Error) {
    if (signal.reason.name === "AbortError") return signal.reason;
  }
  const err = new Error("Request aborted.");
  err.name = "AbortError";
  return err;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (!signal) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
  if (signal.aborted) {
    return Promise.reject(createAbortError(signal));
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(createAbortError(signal));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

export type AiCompletionRetryOptions = {
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  signal?: AbortSignal;
};

/**
 * Retries an AI completion call on HTTP 429/503 and provider overload signals.
 * Never retries when `signal` is aborted or the operation throws an abort error.
 */
export async function withAiCompletionRetry<T>(
  operation: () => Promise<T>,
  options?: AiCompletionRetryOptions,
): Promise<T> {
  const maxAttempts = options?.maxAttempts ?? 4;
  const baseDelayMs = options?.baseDelayMs ?? 500;
  const maxDelayMs = options?.maxDelayMs ?? 12_000;
  const signal = options?.signal;

  let lastError: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    if (signal?.aborted) {
      throw createAbortError(signal);
    }
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (signal?.aborted || isAbortLikeError(error)) {
        throw error;
      }
      const info = getRetryableAiCompletionError(error);
      if (!info.retryable || attempt >= maxAttempts - 1) {
        throw error;
      }
      const exponential = Math.min(baseDelayMs * 2 ** attempt, maxDelayMs);
      const jitter = Math.floor(Math.random() * 200);
      const delay = info.retryAfterMs ?? exponential + jitter;
      await sleep(delay, signal);
    }
  }
  throw lastError;
}