import { NextRequest, NextResponse } from "next/server";
import { caseByIdWhere } from "@/lib/cases/case-access";
import { getSessionFromRequest } from "@/lib/auth/session-from-request";
import { prisma } from "@/lib/prisma";
import {
  clientIntakeAbsoluteUrl,
  createClientIntakeLink,
} from "@/lib/client-intake/create-link";
import { logAnalyticsEvent } from "@/lib/analytics/log-event";
import type { PartyRole } from "@prisma/client";
import {
  getTwilioPhoneNumber,
  isTwilioVoiceConfigured,
  twilioIntakeWebhookUrl,
} from "@/lib/client-intake/voice-config";
import { ensureClientIntakeVoicePin } from "@/lib/client-intake/ensure-voice-pin";
import { sendClientIntakeInviteEmail } from "@/lib/email/senders";
import { z } from "zod";

const optionalEmailSchema = z.string().trim().email();

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const caseIdParam = req.nextUrl.searchParams.get("caseId");
  const unassignedOnly = req.nextUrl.searchParams.get("unassigned") === "true";
  const sourceParam = req.nextUrl.searchParams.get("source");
  const links = await prisma.clientIntakeLink.findMany({
    where: {
      organizationId: session.orgId,
      ...(caseIdParam ? { caseId: caseIdParam } : {}),
      ...(unassignedOnly ? { caseId: null } : {}),
      ...(sourceParam === "FIRM_PORTAL" || sourceParam === "LAWYER"
        ? { source: sourceParam }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  const origin = req.nextUrl.origin;
  const withPins = await Promise.all(links.map((link) => ensureClientIntakeVoicePin(link)));
  return NextResponse.json({
    voice: {
      enabled: isTwilioVoiceConfigured(),
      phoneNumber: getTwilioPhoneNumber(),
    },
    links: withPins.map((link) => ({
      ...link,
      url: clientIntakeAbsoluteUrl(link.token, origin),
      twilioWebhookUrl: twilioIntakeWebhookUrl(link.token),
    })),
  });
}

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const caseId =
    typeof body.caseId === "string" && body.caseId.trim() ? body.caseId.trim() : null;
  const label = typeof body.label === "string" ? body.label : null;
  const partyRole =
    body.partyRole === "DEFENDANT" ? ("DEFENDANT" as PartyRole) : ("PLAINTIFF" as PartyRole);

  let clientEmail: string | null = null;
  if (typeof body.clientEmail === "string" && body.clientEmail.trim()) {
    const parsedEmail = optionalEmailSchema.safeParse(body.clientEmail);
    if (!parsedEmail.success) {
      return NextResponse.json(
        { error: "Enter a valid client email address." },
        { status: 400 },
      );
    }
    clientEmail = parsedEmail.data;
  }

  let expiresAt: Date | null = null;
  if (typeof body.expiresInDays === "number" && body.expiresInDays > 0) {
    expiresAt = new Date(Date.now() + body.expiresInDays * 86_400_000);
  }

  try {
    const link = await createClientIntakeLink({
      organizationId: session.orgId,
      createdByUserId: session.id,
      createdByEmail: session.email,
      access: session,
      caseId,
      label,
      partyRole,
      expiresAt,
    });

    await logAnalyticsEvent(session.orgId, session.id, "intake.client_link_created", {
      caseId,
      linkId: link.id,
    });

    const origin = req.nextUrl.origin;
    const url = clientIntakeAbsoluteUrl(link.token, origin);

    let emailSent = false;
    let emailError: string | undefined;

    if (clientEmail) {
      const [org, matter] = await Promise.all([
        prisma.organization.findUnique({
          where: { id: session.orgId },
          select: { name: true },
        }),
        caseId
          ? prisma.case.findFirst({
              where: caseByIdWhere(session, caseId),
              select: { title: true },
            })
          : Promise.resolve(null),
      ]);

      const sendResult = await sendClientIntakeInviteEmail({
        to: clientEmail,
        firmName: org?.name ?? session.orgName,
        intakeUrl: url,
        clientName: link.label,
        caseTitle: matter?.title ?? null,
        attorneyEmail: session.email,
        expiresAt: link.expiresAt,
        voicePhoneNumber: isTwilioVoiceConfigured() ? getTwilioPhoneNumber() : null,
        voicePin: isTwilioVoiceConfigured() ? link.voicePin : null,
        siteUrl: origin,
      });

      if (sendResult.ok) {
        emailSent = true;
        await logAnalyticsEvent(session.orgId, session.id, "intake.client_link_emailed", {
          caseId,
          linkId: link.id,
        });
      } else {
        emailError = sendResult.error;
      }
    }

    return NextResponse.json({
      link: {
        ...link,
        url,
      },
      emailSent,
      emailError,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "Case not found") {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    console.error("Create client intake link:", error);
    return NextResponse.json({ error: "Failed to create link" }, { status: 500 });
  }
}