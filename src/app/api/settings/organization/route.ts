import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth/session-from-request";
import { invalidateSessionUserCacheForOrg } from "@/lib/auth/build-session-user";
import { prisma } from "@/lib/prisma";
import {
  canEditOrganizationDetails,
  parseOrganizationDetailsPatch,
} from "@/lib/settings/organization-details";
import { firmIntakeAbsoluteUrl } from "@/lib/client-intake/firm-intake-url";
import {
  getTwilioPhoneNumber,
  isTwilioVoiceConfigured,
} from "@/lib/client-intake/voice-config";

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const org = await prisma.organization.findUnique({
    where: { id: session.orgId },
    select: {
      id: true,
      name: true,
      type: true,
      website: true,
      intakeSlug: true,
      publicIntakeEnabled: true,
      _count: {
        select: {
          members: true,
        },
      },
    },
  });

  if (!org) {
    return NextResponse.json(
      { error: "Organization not found" },
      { status: 404 },
    );
  }

  const origin = req.nextUrl.origin;
  const slug = org.intakeSlug;
  const voiceEnabled = await isTwilioVoiceConfigured();

  return NextResponse.json({
    organization: {
      id: org.id,
      name: org.name,
      type: org.type,
      website: org.website,
      memberCount: org._count.members,
    },
    intake: {
      intakeSlug: slug,
      publicIntakeEnabled: org.publicIntakeEnabled,
      publicUrl:
        slug && org.publicIntakeEnabled
          ? firmIntakeAbsoluteUrl(slug, origin)
          : null,
      voice: {
        enabled: voiceEnabled,
        phoneNumber: voiceEnabled ? await getTwilioPhoneNumber() : null,
      },
    },
    canEdit: canEditOrganizationDetails(session.role, session.isSuperAdmin),
  });
}

export async function PATCH(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!canEditOrganizationDetails(session.role, session.isSuperAdmin)) {
    return NextResponse.json(
      { error: "Only organization owners and admins can edit organization details." },
      { status: 403 },
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = parseOrganizationDetailsPatch(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const updated = await prisma.organization.update({
      where: { id: session.orgId },
      data: parsed.data,
      select: {
        id: true,
        name: true,
        type: true,
        website: true,
        _count: {
          select: {
            members: true,
          },
        },
      },
    });
    invalidateSessionUserCacheForOrg(updated.id);

    return NextResponse.json({
      organization: {
        id: updated.id,
        name: updated.name,
        type: updated.type,
        website: updated.website,
        memberCount: updated._count.members,
      },
      canEdit: true,
    });
  } catch (error) {
    console.error("Update organization details error:", error);
    return NextResponse.json(
      { error: "Failed to update organization details." },
      { status: 500 },
    );
  }
}
