import { NextResponse, type NextRequest } from "next/server";
import { rootAuthCallbackRedirectPath } from "@/lib/auth/root-auth-callback-path";

/**
 * Supabase sometimes redirects to Site URL (/) with ?code= instead of
 * /auth/callback. Forward those requests so the session can be exchanged.
 */
export function redirectRootAuthCallback(
  request: NextRequest,
): NextResponse | null {
  const target = rootAuthCallbackRedirectPath(
    request.nextUrl.pathname,
    request.nextUrl.searchParams,
  );
  if (!target) {
    return null;
  }

  const url = request.nextUrl.clone();
  const parsed = new URL(target, url.origin);
  url.pathname = parsed.pathname;
  url.search = parsed.search;
  return NextResponse.redirect(url);
}

export { rootAuthCallbackRedirectPath } from "@/lib/auth/root-auth-callback-path";