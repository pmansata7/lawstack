import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { validateIntakeSlug } from "@/lib/client-intake/intake-slug";
import { firmIntakeAbsoluteUrl } from "@/lib/client-intake/firm-intake-url";
import {
  getTwilioPhoneNumber,
  isTwilioVoiceConfigured,
} from "@/lib/client-intake/voice-config";
import { canEditOrganizationDetails } from "@/lib/settings/organization-details";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const org = await prisma.organization.findUnique({
    where: { id: session.orgId },
    select: {
      intakeSlug: true,
      publicIntakeEnabled: true,
      name: true,
    },
  });
  if (!org) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const origin = req.nextUrl.origin;
  const slug = org.intakeSlug;
  const voiceEnabled = await isTwilioVoiceConfigured();
  return NextResponse.json({
    intakeSlug: slug,
    publicIntakeEnabled: org.publicIntakeEnabled,
    publicUrl: slug && org.publicIntakeEnabled ? firmIntakeAbsoluteUrl(slug, origin) : null,
    voice: {
      enabled: voiceEnabled,
      phoneNumber: voiceEnabled ? await getTwilioPhoneNumber() : null,
    },
  });
}

export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (!canEditOrganizationDetails(session.role, session.isSuperAdmin)) {
    return NextResponse.json(
      { error: "Only organization owners and admins can edit public intake settings." },
      { status: 403 },
    );
  }

  const body = await req.json().catch(() => ({}));
  const data: { intakeSlug?: string | null; publicIntakeEnabled?: boolean } = {};

  if (typeof body.publicIntakeEnabled === "boolean") {
    data.publicIntakeEnabled = body.publicIntakeEnabled;
  }

  if (body.intakeSlug === null || body.intakeSlug === "") {
    data.intakeSlug = null;
  } else if (typeof body.intakeSlug === "string") {
    const validated = validateIntakeSlug(body.intakeSlug);
    if (!validated.ok) {
      return NextResponse.json({ error: validated.error }, { status: 400 });
    }
    const taken = await prisma.organization.findFirst({
      where: {
        intakeSlug: validated.slug,
        NOT: { id: session.orgId },
      },
      select: { id: true },
    });
    if (taken) {
      return NextResponse.json({ error: "This slug is already in use." }, { status: 409 });
    }
    data.intakeSlug = validated.slug;
  }

  if (!("intakeSlug" in data) && !("publicIntakeEnabled" in data)) {
    return NextResponse.json({ error: "No changes provided." }, { status: 400 });
  }

  if (data.publicIntakeEnabled && !data.intakeSlug) {
    const current = await prisma.organization.findUnique({
      where: { id: session.orgId },
      select: { intakeSlug: true },
    });
    if (!current?.intakeSlug) {
      return NextResponse.json(
        { error: "Set an intake slug before enabling public intake." },
        { status: 400 },
      );
    }
  }

  const updated = await prisma.organization.update({
    where: { id: session.orgId },
    data,
    select: { intakeSlug: true, publicIntakeEnabled: true },
  });

  const origin = req.nextUrl.origin;
  return NextResponse.json({
    intakeSlug: updated.intakeSlug,
    publicIntakeEnabled: updated.publicIntakeEnabled,
    publicUrl:
      updated.intakeSlug && updated.publicIntakeEnabled
        ? firmIntakeAbsoluteUrl(updated.intakeSlug, origin)
        : null,
  });
}