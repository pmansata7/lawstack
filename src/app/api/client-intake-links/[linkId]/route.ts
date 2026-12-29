import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth/session-from-request";
import { prisma } from "@/lib/prisma";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ linkId: string }> },
) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { linkId } = await params;
  const body = await req.json().catch(() => ({}));

  const link = await prisma.clientIntakeLink.findFirst({
    where: { id: linkId, organizationId: session.orgId },
    select: { id: true },
  });
  if (!link) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const data: { revokedAt?: Date; label?: string | null } = {};
  if (body.revoke === true) {
    data.revokedAt = new Date();
  }
  if (typeof body.label === "string") {
    data.label = body.label.trim() || null;
  }

  const updated = await prisma.clientIntakeLink.update({
    where: { id: linkId },
    data,
    select: {
      id: true,
      label: true,
      status: true,
      revokedAt: true,
      expiresAt: true,
      updatedAt: true,
    },
  });
  return NextResponse.json({ link: updated });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ linkId: string }> },
) {
  const session = await getSessionFromRequest(_req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { linkId } = await params;

  const link = await prisma.clientIntakeLink.findFirst({
    where: { id: linkId, organizationId: session.orgId },
    select: { id: true, status: true },
  });
  if (!link) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (link.status === "COMPLETED") {
    return NextResponse.json(
      { error: "Submitted intakes cannot be deleted. Open the matter instead." },
      { status: 400 },
    );
  }

  await prisma.clientIntakeLink.delete({ where: { id: linkId } });
  return NextResponse.json({ ok: true });
}