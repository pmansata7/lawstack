import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: import("next/server").NextRequest) {
  return await updateSession(request);
}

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
