import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { redirectRootAuthCallback } from "@/lib/auth/redirect-auth-callback";
import {
  SUPER_ADMIN_PATH,
  isLegacyAiSettingsPath,
  isSuperAdminEmail,
  isSuperAdminPath,
} from "@/lib/auth/super-admin";
import { getSupabaseConfig } from "@/lib/supabase/config";

const protectedPaths = ["/dashboard", "/cases", "/settings", SUPER_ADMIN_PATH];
/** Logged-in users are sent to the app from these paths (not signup — org may still be missing). */
const authPaths = ["/login", "/forgot-password"];

export async function updateSession(request: NextRequest) {
  const authCallbackRedirect = redirectRootAuthCallback(request);
  if (authCallbackRedirect) {
    return authCallbackRedirect;
  }

  const pathname = request.nextUrl.pathname;
  /** Public marketing home — no cookie refresh or getUser() on every anonymous hit. */
  if (pathname === "/") {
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
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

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

    if (user && authPaths.includes(pathname)) {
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

  supabaseResponse.headers.set("x-pathname", request.nextUrl.pathname);
  return supabaseResponse;
}
