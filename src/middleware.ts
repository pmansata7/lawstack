import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: import("next/server").NextRequest) {
  return await updateSession(request);
}

/** Paths that refresh Supabase cookies and enforce login redirects. Public routes
 *  (/intake/*, /start/*, /invite/*) and /api/* are intentionally omitted —
 *  those handlers call getSession / getSessionFromRequest in Node. */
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
