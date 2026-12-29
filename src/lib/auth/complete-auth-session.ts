import type { SupabaseClient, User } from "@supabase/supabase-js";
import { provisionOrganizationForUser } from "@/lib/auth/provision-organization";
import { prisma } from "@/lib/prisma";

function defaultOrgNameForUser(
  email: string,
  metadata: Record<string, unknown> | undefined,
): string {
  const fromMeta = metadata?.org_name;
  if (typeof fromMeta === "string" && fromMeta.trim()) {
    return fromMeta.trim();
  }

  const fullName = metadata?.full_name;
  if (typeof fullName === "string" && fullName.trim()) {
    return `${fullName.trim()}'s Organization`;
  }

  const local = email.split("@")[0]?.trim();
  if (local) {
    return `${local}'s Organization`;
  }

  return "My Organization";
}

export async function provisionOrgForAuthenticatedUser(
  supabase: SupabaseClient,
  authenticatedUser?: User | null,
): Promise<void> {
  const user =
    authenticatedUser ??
    (await supabase.auth.getUser()).data.user;

  if (!user?.email) return;

  try {
    const existing = await prisma.orgMember.findFirst({
      where: { userId: user.id },
      select: { id: true },
    });
    if (existing) return;

    const metadata = user.user_metadata as Record<string, unknown> | undefined;
    const inviteToken =
      typeof metadata?.invite_token === "string"
        ? metadata.invite_token
        : undefined;
    const hasExplicitOrgName =
      typeof metadata?.org_name === "string" &&
      metadata.org_name.trim().length > 0;

    const orgName = defaultOrgNameForUser(user.email, metadata);

    await provisionOrganizationForUser({
      userId: user.id,
      email: user.email,
      orgName,
      orgType: user.user_metadata?.org_type as string | undefined,
      fullName: user.user_metadata?.full_name as string | undefined,
      inviteToken,
      allowEmailInviteLookup: !hasExplicitOrgName,
      skipExistingCheck: true,
    });
  } catch (provisionError) {
    console.error("Auth org provision error:", provisionError);
  }
}
