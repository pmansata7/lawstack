const AUTH_CALLBACK_QUERY_KEYS = [
  "code",
  "token_hash",
  "type",
  "error",
  "error_description",
] as const;

/** Whether Supabase sent an auth callback query to Site URL `/`. */
export function rootAuthCallbackRedirectPath(
  pathname: string,
  searchParams: URLSearchParams,
): string | null {
  if (pathname !== "/") {
    return null;
  }

  const hasAuthQuery = AUTH_CALLBACK_QUERY_KEYS.some((key) =>
    searchParams.has(key),
  );
  if (!hasAuthQuery) {
    return null;
  }

  const query = new URLSearchParams();
  for (const key of AUTH_CALLBACK_QUERY_KEYS) {
    const value = searchParams.get(key);
    if (value !== null) {
      query.set(key, value);
    }
  }
  const qs = query.toString();
  return qs ? `/auth/callback?${qs}` : "/auth/callback";
}