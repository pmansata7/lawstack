import { getAuthFetchHeaders } from "@/lib/auth/auth-fetch-headers";

/**
 * Starts the workspace API request on same-origin cookies immediately while
 * resolving Bearer headers in parallel (post sign-in / cookie refresh).
 */
export async function fetchWorkspaceAuthenticated(
  path: string,
  init?: Pick<RequestInit, "method" | "body" | "signal">,
): Promise<Response> {
  const baseInit: RequestInit = {
    credentials: "same-origin",
    cache: "no-store",
    method: init?.method,
    body: init?.body,
    signal: init?.signal,
  };

  const cookieAttempt = fetch(path, {
    ...baseInit,
    headers: { "Content-Type": "application/json" },
  });

  const [firstResponse, authHeaders] = await Promise.all([
    cookieAttempt,
    getAuthFetchHeaders(),
  ]);

  if (firstResponse.status !== 401) {
    return firstResponse;
  }

  return fetch(path, {
    ...baseInit,
    headers: authHeaders,
  });
}