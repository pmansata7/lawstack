import { cache } from "react";
import { headers } from "next/headers";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  getVerifiedSupabaseClaims,
  type VerifiedSupabaseUser,
} from "@/lib/supabase/verify-claims";
import {
  buildSessionUserFromIds,
  invalidateSessionUserCache,
} from "@/lib/auth/build-session-user";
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

const inflightAutoProvisions = new Map<string, Promise<SessionUser | null>>();

/**
 * Rare fallback (first sign-in after email confirmation when /auth/callback did
 * not run): provisions the user's organization lazily only when no OrgMember row
 * exists yet, so normal sign-ins never block on POST /api/auth/signup.
 */
async function tryAutoProvisionSession(
  user: VerifiedSupabaseUser,
): Promise<SessionUser | null> {
  const inviteToken =
    typeof user.user_metadata?.invite_token === "string"
      ? user.user_metadata.invite_token.trim()
      : undefined;
  const orgName =
    typeof user.user_metadata?.org_name === "string"
      ? user.user_metadata.org_name.trim()
      : undefined;

  if (!orgName && !inviteToken) return null;

  const existing = inflightAutoProvisions.get(user.id);
  if (existing) return existing;

  const run = (async (): Promise<SessionUser | null> => {
    try {
      const { provisionOrganizationForUser } = await import(
        "@/lib/auth/provision-organization"
      );
      await provisionOrganizationForUser({
        userId: user.id,
        email: user.email,
        orgName: orgName ?? "",
        orgType: user.user_metadata?.org_type as string | undefined,
        fullName: user.user_metadata?.full_name as string | undefined,
        inviteToken,
        allowEmailInviteLookup: !orgName,
      });
      invalidateSessionUserCache(user.id);
      return buildSessionUserFromIds(user.id, user.email);
    } catch (error) {
      console.error("getSession auto-provision error:", error);
      return null;
    }
  })().finally(() => {
    if (inflightAutoProvisions.get(user.id) === run) {
      inflightAutoProvisions.delete(user.id);
    }
  });

  inflightAutoProvisions.set(user.id, run);
  return run;
}

export const getSession = cache(async function getSession(): Promise<SessionUser | null> {
  if (!isSupabaseConfigured()) {
    return null;
  }

  try {
    const requestHeaders = await headers();
    const fromMiddleware = readMiddlewareAuthHeaders(requestHeaders);
    if (fromMiddleware) {
      const existing = await buildSessionUserFromIds(
        fromMiddleware.userId,
        fromMiddleware.email,
      );
      if (existing) return existing;

      // Only hit claims/metadata when an authenticated user lacks an OrgMember row.
      const supabase = await createSupabaseServerClient();
      const verified = await getVerifiedSupabaseClaims(supabase);
      if (verified?.email) {
        return tryAutoProvisionSession(verified);
      }
      return null;
    }

    const supabase = await createSupabaseServerClient();
    const authHeader = requestHeaders.get("authorization");
    let user: VerifiedSupabaseUser | null = null;
    if (authHeader?.startsWith("Bearer ")) {
      user = await getVerifiedSupabaseClaims(supabase, authHeader.slice(7));
    }
    if (!user) {
      user = await getVerifiedSupabaseClaims(supabase);
    }

    if (!user?.email) return null;

    const session = await buildSessionUserFromIds(user.id, user.email);
    if (session) return session;

    return tryAutoProvisionSession(user);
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