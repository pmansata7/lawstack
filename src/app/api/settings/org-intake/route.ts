import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { validateIntakeSlug } from "@/lib/client-intake/intake-slug";
import { firmIntakeAbsoluteUrl } from "@/lib/client-intake/firm-intake-url";
import {
  getOrgTwilioCredentials,
  isTwilioVoiceConfiguredForOrg,
} from "@/lib/client-intake/voice-config";
import { isClientIntakeAiConfigured } from "@/lib/client-intake/resolve-ai-provider";

function normalizePhone(value: string): string {
  return value.replace(/\s/g, "").trim();
}

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const org = await prisma.organization.findUnique({
    where: { id: session.orgId },
    select: {
      intakeSlug: true,
      publicIntakeEnabled: true,
      name: true,
      twilioPhoneNumber: true,
      twilioAccountSid: true,
      twilioAuthToken: true,
    },
  });
  if (!org) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const origin = req.nextUrl.origin;
  const slug = org.intakeSlug;
  const twilioCreds = await getOrgTwilioCredentials(session.orgId);
  return NextResponse.json({
    intakeSlug: slug,
    publicIntakeEnabled: org.publicIntakeEnabled,
    publicUrl: slug && org.publicIntakeEnabled ? firmIntakeAbsoluteUrl(slug, origin) : null,
    aiConfigured: await isClientIntakeAiConfigured(session.orgId),
    voice: {
      enabled: await isTwilioVoiceConfiguredForOrg(session.orgId),
      phoneNumber: twilioCreds?.phoneNumber ?? null,
      hasAccountSid: Boolean(org.twilioAccountSid),
      hasAuthToken: Boolean(org.twilioAuthToken),
    },
  });
}

export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const data: {
    intakeSlug?: string | null;
    publicIntakeEnabled?: boolean;
    twilioAccountSid?: string | null;
    twilioAuthToken?: string | null;
    twilioPhoneNumber?: string | null;
  } = {};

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

  if (body.twilioAccountSid === null || body.twilioAccountSid === "") {
    data.twilioAccountSid = null;
  } else if (typeof body.twilioAccountSid === "string") {
    data.twilioAccountSid = body.twilioAccountSid.trim() || null;
  }

  if (body.twilioAuthToken === null || body.twilioAuthToken === "") {
    data.twilioAuthToken = null;
  } else if (typeof body.twilioAuthToken === "string") {
    data.twilioAuthToken = body.twilioAuthToken.trim() || null;
  }

  if (body.twilioPhoneNumber === null || body.twilioPhoneNumber === "") {
    data.twilioPhoneNumber = null;
  } else if (typeof body.twilioPhoneNumber === "string") {
    data.twilioPhoneNumber = normalizePhone(body.twilioPhoneNumber) || null;
  }

  if (Object.keys(data).length === 0) {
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
    select: {
      intakeSlug: true,
      publicIntakeEnabled: true,
      twilioPhoneNumber: true,
      twilioAccountSid: true,
      twilioAuthToken: true,
    },
  });

  const origin = req.nextUrl.origin;
  return NextResponse.json({
    intakeSlug: updated.intakeSlug,
    publicIntakeEnabled: updated.publicIntakeEnabled,
    publicUrl:
      updated.intakeSlug && updated.publicIntakeEnabled
        ? firmIntakeAbsoluteUrl(updated.intakeSlug, origin)
        : null,
    voice: {
      enabled: await isTwilioVoiceConfiguredForOrg(session.orgId),
      phoneNumber: updated.twilioPhoneNumber,
      hasAccountSid: Boolean(updated.twilioAccountSid),
      hasAuthToken: Boolean(updated.twilioAuthToken),
    },
  });
}