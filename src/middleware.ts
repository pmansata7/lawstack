import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: import("next/server").NextRequest) {
  return await updateSession(request);
}

/** Paths that refresh Supabase cookies and enforce login redirects. `/` is matched
 *  so Supabase `/?code=` callbacks forward to /auth/callback and signed-in users
 *  visiting `/` are redirected to `/dashboard`; updateSession skips getUser() on
 *  anonymous visits. Public intake and /api/* are omitted. */
export const config = {
  matcher: [
    "/",
    "/login",
    "/forgot-password",
    "/auth/:path*",
    "/dashboard/:path*",
    "/cases/:path*",
    "/settings/:path*",
    "/admin/:path*",
  ],
};
