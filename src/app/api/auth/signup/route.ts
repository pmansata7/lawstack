import { NextRequest, NextResponse } from "next/server";
import { getRequestUser } from "@/lib/auth/get-request-user";
import { provisionOrganizationForUser } from "@/lib/auth/provision-organization";

export async function POST(req: NextRequest) {
  try {
    const { userId, email, fullName, orgName, orgType, inviteToken } =
      await req.json();

    if (!userId || !email) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 },
      );
    }

    const user = await getRequestUser(req, userId);

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const resolvedInviteToken =
      (typeof inviteToken === "string" && inviteToken.trim()) ||
      (typeof user.user_metadata?.invite_token === "string" &&
        user.user_metadata.invite_token.trim()) ||
      undefined;

    const resolvedOrgName =
      (typeof orgName === "string" && orgName.trim()) ||
      (typeof user.user_metadata?.org_name === "string" &&
        user.user_metadata.org_name.trim()) ||
      undefined;

    if (!resolvedOrgName && !resolvedInviteToken) {
      return NextResponse.json(
        { error: "Organization name is required" },
        { status: 400 },
      );
    }

    const resolvedOrgType =
      orgType ?? (user.user_metadata?.org_type as string | undefined);

    const resolvedFullName =
      fullName ?? (user.user_metadata?.full_name as string | undefined);

    const resolvedEmail = user.email ?? email;

    const result = await provisionOrganizationForUser({
      userId,
      email: resolvedEmail,
      orgName: resolvedOrgName ?? "",
      orgType: resolvedOrgType,
      fullName: resolvedFullName,
      inviteToken: resolvedInviteToken,
      allowEmailInviteLookup: !resolvedOrgName,
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error("Signup error:", error);
    return NextResponse.json(
      { error: "Failed to create organization" },
      { status: 500 },
    );
  }
}
