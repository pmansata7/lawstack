import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: import("next/server").NextRequest) {
  return await updateSession(request);
}

/** Paths that refresh Supabase cookies and enforce login redirects. `/` is matched
 *  only so Supabase `/?code=` callbacks forward to /auth/callback; updateSession
 *  skips getUser() on plain marketing visits. Public intake and /api/* are omitted. */
export const config = {
  matcher: [
    "/",
    "/login",
    "/signup",
    "/forgot-password",
    "/auth/:path*",
    "/dashboard/:path*",
    "/cases/:path*",
    "/settings/:path*",
    "/admin/:path*",
  ],
};
