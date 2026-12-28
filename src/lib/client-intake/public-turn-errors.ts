export type PublicIntakeTurnErrorResponse = {
  status: number;
  error: string;
};

function isCompletionJsonParseError(error: unknown): boolean {
  if (error instanceof SyntaxError) return true;
  return (
    error instanceof Error && error.message === "Model returned an empty response."
  );
}

export function isRetryableIntakePersistenceError(error: unknown): boolean {
  if (!error || typeof error !== "object" || !("code" in error)) return false;
  const code = String((error as { code: unknown }).code);
  return code.startsWith("P");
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