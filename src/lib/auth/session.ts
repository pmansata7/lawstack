import { cache } from "react";
import { headers } from "next/headers";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { buildSessionUserFromIds } from "@/lib/auth/build-session-user";
import { readMiddlewareAuthHeaders } from "@/lib/auth/middleware-auth-headers";
import type { AccessTier } from "@/lib/auth/roles";

export interface SessionUser {
  id: string;
  email: string;
  orgId: string;
  orgName: string;
  orgType: string;
  role: string;
  isSuperAdmin: boolean;
  isOrgAdmin: boolean;
  accessTier: AccessTier;
}

export const getSession = cache(async function getSession(): Promise<SessionUser | null> {
  if (!isSupabaseConfigured()) {
    return null;
  }

  try {
    const requestHeaders = await headers();
    const fromMiddleware = readMiddlewareAuthHeaders(requestHeaders);
    if (fromMiddleware) {
      return buildSessionUserFromIds(
        fromMiddleware.userId,
        fromMiddleware.email,
      );
    }

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError) {
      console.error("getSession auth error:", authError);
      return null;
    }

    if (!user?.email) return null;

    return buildSessionUserFromIds(user.id, user.email);
  } catch (error) {
    console.error("getSession error:", error);
    return null;
  }
});

export async function requireSession(): Promise<SessionUser> {
  const session = await getSession();
  if (!session) {
    throw new Error("Unauthorized");
  }
  return session;
}