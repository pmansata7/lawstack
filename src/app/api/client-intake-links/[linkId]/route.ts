import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth/session-from-request";
import { prisma } from "@/lib/prisma";
import { computeRenewedIntakeExpiry } from "@/lib/client-intake/dedupe-helpers";
import { firmVisibleClientIntakeLinksWhere } from "@/lib/client-intake/inbox-links";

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
    where: {
      id: linkId,
      organizationId: session.orgId,
      AND: [firmVisibleClientIntakeLinksWhere()],
    },
    select: { id: true, revokedAt: true, expiresAt: true },
  });
  if (!link) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const data: { revokedAt?: Date; label?: string | null; expiresAt?: Date | null } = {};
  if (body.revoke === true) {
    data.revokedAt = new Date();
  }
  if (typeof body.label === "string") {
    data.label = body.label.trim() || null;
  }

  const wantsExpiryChange =
    body.expiresInDays !== undefined || body.renewExpiry === true;
  if (wantsExpiryChange) {
    if (link.revokedAt) {
      return NextResponse.json(
        { error: "This intake link has been revoked." },
        { status: 400 },
      );
    }
    const expiresInDays =
      body.expiresInDays === null
        ? null
        : typeof body.expiresInDays === "number" &&
            Number.isInteger(body.expiresInDays) &&
            body.expiresInDays > 0
          ? body.expiresInDays
          : undefined;
    if (
      body.expiresInDays !== undefined &&
      body.expiresInDays !== null &&
      expiresInDays === undefined
    ) {
      return NextResponse.json(
        { error: "expiresInDays must be a positive integer or null." },
        { status: 400 },
      );
    }
    data.expiresAt = computeRenewedIntakeExpiry(link.expiresAt, expiresInDays);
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
    where: {
      id: linkId,
      organizationId: session.orgId,
      AND: [firmVisibleClientIntakeLinksWhere()],
    },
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