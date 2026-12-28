import { isCompletionJsonParseError } from "../ai/parse-completion-json.ts";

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

  const errRecord = error as { status?: unknown; code?: unknown };
  if (errRecord?.status === 429) {
    return {
      status: 429,
      error: "Intake is busy right now. Please wait a moment and try again.",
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