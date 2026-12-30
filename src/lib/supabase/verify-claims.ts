import type { SupabaseClient } from "@supabase/supabase-js";

export type VerifiedSupabaseUser = {
  id: string;
  email: string;
  user_metadata: Record<string, unknown>;
};

/**
 * Verifies the Supabase JWT locally via Supabase Auth's built-in `GLOBAL_JWKS`
 * asymmetric JWKS cache (ES256/RS256) using Web Crypto (`supabase.auth.getClaims`),
 * avoiding a 200-500ms HTTPS round-trip to Supabase Auth on warm Edge and Node isolates.
 *
 * - When `jwt` is omitted and no session cookie exists, `getClaims` returns
 *   immediately with zero network calls (including zero JWKS fetches).
 * - When an access token is expired, `getClaims` refreshes it via `getSession()`
 *   and persists updated cookies through `setAll`.
 * - If a project uses HS256 or a signing key rotates, `getClaims` transparently
 *   refreshes `/.well-known/jwks.json` or falls back to `getUser()`.
 */
export async function getVerifiedSupabaseClaims(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any>,
  jwt?: string,
): Promise<VerifiedSupabaseUser | null> {
  const { data, error } = await supabase.auth.getClaims(jwt);

  if (error || !data?.claims?.sub) {
    return null;
  }

  const claims = data.claims as Record<string, unknown>;
  const id = typeof claims.sub === "string" ? claims.sub : "";
  if (!id) return null;

  const email = typeof claims.email === "string" ? claims.email : "";
  const rawMeta = claims.user_metadata;
  const user_metadata =
    rawMeta && typeof rawMeta === "object" && !Array.isArray(rawMeta)
      ? (rawMeta as Record<string, unknown>)
      : {};

  return { id, email, user_metadata };
}
