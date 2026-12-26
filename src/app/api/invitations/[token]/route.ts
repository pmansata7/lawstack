import { NextRequest, NextResponse } from "next/server";
import { getRequestUser } from "@/lib/auth/get-request-user";
import {
  acceptInvitationForUser,
  getPublicInvitationByToken,
} from "@/lib/auth/invitations";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const invitation = await getPublicInvitationByToken(token);

  if (!invitation) {
    return NextResponse.json(
      { error: "Invitation not found." },
      { status: 404 },
    );
  }

  return NextResponse.json({ invitation });
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  const user = await getRequestUser(req);
  if (!user?.email) {
    return NextResponse.json(
      { error: "Please sign in to accept this invitation." },
      { status: 401 },
    );
  }

  const { token } = await params;
  const result = await acceptInvitationForUser({
    token,
    userId: user.id,
    email: user.email,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({
    ok: true,
    organizationId: result.organizationId,
    organizationName: result.organizationName,
    role: result.role,
    alreadyMember: result.alreadyMember,
  });
}
