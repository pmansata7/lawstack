import { isCompletionJsonParseError } from "../ai/parse-completion-json.ts";
import {
  isPlatformAiBillingOrAuthError,
  isProviderRateLimitStyleError,
  PUBLIC_INTAKE_BUSY_MESSAGE,
} from "../ai/completion-retry.ts";

export { PUBLIC_INTAKE_BUSY_MESSAGE };

export const PUBLIC_INTAKE_PLATFORM_AI_MESSAGE =
  "Intake can't use platform AI right now (billing or API credentials). Ask your firm to check Lawstack Super Admin → AI settings or add platform credits.";

export type PublicIntakeTurnErrorResponse = {
  status: number;
  error: string;
};

const RETRYABLE_PRISMA_CODES = new Set([
  "P1000",
  "P1001",
  "P1002",
  "P1008",
  "P1017",
  "P2024",
]);

export function isRetryableIntakePersistenceError(error: unknown): boolean {
  if (!error || typeof error !== "object" || !("code" in error)) return false;
  return RETRYABLE_PRISMA_CODES.has(String((error as { code: unknown }).code));
}

export function classifyPublicIntakeTurnError(
  error: unknown,
): PublicIntakeTurnErrorResponse | null {
  if (isCompletionJsonParseError(error)) {
    return {
      status: 502,
      error: "We couldn't process that step. Please try again.",
    };
  }

  if (isPlatformAiBillingOrAuthError(error)) {
    return {
      status: 503,
      error: PUBLIC_INTAKE_PLATFORM_AI_MESSAGE,
    };
  }

  const errRecord = error as { status?: unknown; code?: unknown };
  if (errRecord?.status === 429 || isProviderRateLimitStyleError(error)) {
    return {
      status: 429,
      error: PUBLIC_INTAKE_BUSY_MESSAGE,
    };
  }

  if (isRetryableIntakePersistenceError(error)) {
    return {
      status: 502,
      error: "We couldn't save that step. Please try again.",
    };
  }

  return null;
}