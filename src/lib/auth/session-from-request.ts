import type { NextRequest } from "next/server";
import {
  buildSessionUserFromIds,
  invalidateSessionUserCache,
} from "@/lib/auth/build-session-user";
import { getRequestUser } from "@/lib/auth/get-request-user";
import { provisionOrganizationForUser } from "@/lib/auth/provision-organization";
import type { SessionUser } from "@/lib/auth/session";

export async function getSessionFromRequest(
  req: NextRequest,
): Promise<SessionUser | null> {
  const user = await getRequestUser(req);
  if (!user?.email) return null;

  const session = await buildSessionUserFromIds(user.id, user.email);
  if (session) return session;

  const inviteToken = user.user_metadata?.invite_token as string | undefined;
  const orgName = user.user_metadata?.org_name as string | undefined;
  if (!orgName && !inviteToken) return null;

  try {
    await provisionOrganizationForUser({
      userId: user.id,
      email: user.email,
      orgName: orgName ?? "",
      orgType: user.user_metadata?.org_type as string | undefined,
      fullName: user.user_metadata?.full_name as string | undefined,
      inviteToken,
      skipExistingCheck: true,
    });
    invalidateSessionUserCache(user.id);
  } catch (error) {
    console.error("getSessionFromRequest org provision error:", error);
    return null;
  }

  return buildSessionUserFromIds(user.id, user.email);
}