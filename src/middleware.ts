import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: import("next/server").NextRequest) {
  return await updateSession(request);
}

/** Paths that refresh Supabase cookies and enforce login redirects. Marketing `/`,
 *  public intake (/intake/*, /start/*, /invite/*), and /api/* are omitted —
 *  those handlers call getSession in Node when needed. */
export const config = {
  matcher: [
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
