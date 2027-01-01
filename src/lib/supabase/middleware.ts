import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { redirectRootAuthCallback } from "@/lib/auth/redirect-auth-callback";
import {
  forwardMiddlewareAuthHeaders,
  stripMiddlewareAuthHeaders,
} from "@/lib/auth/middleware-auth-forward-edge";
import {
  SUPER_ADMIN_PATH,
  isLegacyAiSettingsPath,
  isSuperAdminEmail,
  isSuperAdminPath,
} from "@/lib/auth/super-admin";
import { getSupabaseConfig } from "@/lib/supabase/config";
import {
  getVerifiedSupabaseClaims,
  type VerifiedSupabaseUser,
} from "@/lib/supabase/verify-claims";

const protectedPaths = ["/dashboard", "/cases", "/settings", SUPER_ADMIN_PATH];
/** Logged-in users are sent to the app from these paths (not signup — org may still be missing). */
const authPaths = ["/login", "/forgot-password"];

async function finalizeSessionResponse(
  request: NextRequest,
  supabaseResponse: NextResponse,
  middlewareUser: VerifiedSupabaseUser | null,
  pathname: string,
): Promise<NextResponse> {
  const requestHeaders = await forwardMiddlewareAuthHeaders(
    request.headers,
    middlewareUser,
  );
  requestHeaders.set("x-pathname", pathname);
  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });
  for (const cookie of supabaseResponse.cookies.getAll()) {
    response.cookies.set(cookie);
  }
  response.headers.set("x-pathname", pathname);
  return response;
}

export async function updateSession(request: NextRequest) {
  const authCallbackRedirect = redirectRootAuthCallback(request);
  if (authCallbackRedirect) {
    return authCallbackRedirect;
  }

  const pathname = request.nextUrl.pathname;
  /** Auth callback route handler — skip middleware getUser(). */
  if (pathname === "/auth/callback") {
    return NextResponse.next({ request });
  }

  const hasSupabaseCookie = request.cookies
    .getAll()
    .some((c) => c.name.startsWith("sb-"));

  /**
   * Anonymous visits to the marketing home, /login or /forgot-password without
   * Supabase cookies cannot redirect — skip getUser().
   */
  if ((pathname === "/" || authPaths.includes(pathname)) && !hasSupabaseCookie) {
    return NextResponse.next({ request });
  }

  const supabaseConfig = getSupabaseConfig();
  if (!supabaseConfig) {
    const isProtected = protectedPaths.some((p) =>
      request.nextUrl.pathname.startsWith(p),
    );
    if (isProtected) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("error", "config");
      return NextResponse.redirect(url);
    }
    return NextResponse.next({ request });
  }

  let middlewareUser: VerifiedSupabaseUser | null = null;
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    supabaseConfig.url,
    supabaseConfig.anonKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          const requestHeaders = stripMiddlewareAuthHeaders(request.headers);
          supabaseResponse = NextResponse.next({
            request: { headers: requestHeaders },
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  try {
    const user = await getVerifiedSupabaseClaims(supabase);

    middlewareUser = user;
    const isProtected = protectedPaths.some((p) => pathname.startsWith(p));

    if (!user && isProtected) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("redirect", pathname);
      return NextResponse.redirect(url);
    }

    if (user && isSuperAdminPath(pathname) && !isSuperAdminEmail(user.email)) {
      const url = request.nextUrl.clone();
      url.pathname = "/dashboard";
      return NextResponse.redirect(url);
    }

    if (user && isLegacyAiSettingsPath(pathname)) {
      const url = request.nextUrl.clone();
      url.pathname = isSuperAdminEmail(user.email)
        ? SUPER_ADMIN_PATH
        : "/dashboard";
      return NextResponse.redirect(url);
    }

    if (user && (pathname === "/" || authPaths.includes(pathname))) {
      const url = request.nextUrl.clone();
      url.pathname = "/dashboard";
      return NextResponse.redirect(url);
    }
  } catch (error) {
    console.error("Middleware auth error:", error);
    const isProtected = protectedPaths.some((p) =>
      request.nextUrl.pathname.startsWith(p),
    );
    if (isProtected) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("error", "auth");
      return NextResponse.redirect(url);
    }
  }

  return await finalizeSessionResponse(
    request,
    supabaseResponse,
    middlewareUser,
    pathname,
  );
}