import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth/session-from-request";
import { prisma } from "@/lib/prisma";
import {
  clientIntakeAbsoluteUrl,
  createClientIntakeLink,
} from "@/lib/client-intake/create-link";
import { logAnalyticsEvent } from "@/lib/analytics/log-event";
import type { ClientIntakeLinkSource, PartyRole, Prisma } from "@prisma/client";
import {
  getTwilioPhoneNumber,
  isTwilioVoiceConfigured,
  twilioIntakeWebhookUrl,
} from "@/lib/client-intake/voice-config";
import { ensureClientIntakeVoicePin } from "@/lib/client-intake/ensure-voice-pin";
import {
  findActiveLawyerIntakeInvite,
  normalizeClientIntakeEmail,
} from "@/lib/client-intake/dedupe";
import { sendLawyerClientIntakeInviteEmail } from "@/lib/client-intake/send-invite-email";
import { z } from "zod";

const createInviteSchema = z.object({
  label: z.string().trim().min(1, "Enter the client's name."),
  clientEmail: z.string().trim().email("Enter a valid client email address."),
  caseId: z.union([z.string().trim().min(1), z.null()]).optional(),
  partyRole: z.enum(["PLAINTIFF", "DEFENDANT"]).optional(),
  expiresInDays: z.union([z.number().int().positive(), z.null()]).optional(),
});

function serializeLink(
  link: Awaited<ReturnType<typeof ensureClientIntakeVoicePin>>,
  origin: string,
  caseTitle?: string | null,
) {
  return {
    ...link,
    url: clientIntakeAbsoluteUrl(link.token, origin),
    twilioWebhookUrl: twilioIntakeWebhookUrl(link.token),
    caseTitle: caseTitle ?? null,
  };
}

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const origin = req.nextUrl.origin;
  const scope = req.nextUrl.searchParams.get("scope") ?? "share";
  const caseIdParam = req.nextUrl.searchParams.get("caseId");
  const unassignedOnly = req.nextUrl.searchParams.get("unassigned") === "true";
  const sourceParam = req.nextUrl.searchParams.get("source");

  const inboxMode = scope === "inbox";

  const where: Prisma.ClientIntakeLinkWhereInput = {
    organizationId: session.orgId,
    ...(caseIdParam ? { caseId: caseIdParam } : {}),
    ...(unassignedOnly ? { caseId: null } : {}),
    ...(sourceParam === "FIRM_PORTAL" || sourceParam === "LAWYER"
      ? { source: sourceParam as ClientIntakeLinkSource }
      : {}),
  };

  const voicePayload = {
    voice: {
      enabled: isTwilioVoiceConfigured(),
      phoneNumber: getTwilioPhoneNumber(),
    },
  };

  if (inboxMode) {
    const rows = await prisma.clientIntakeLink.findMany({
      where,
      orderBy: [
        { completedAt: { sort: "desc", nulls: "last" } },
        { updatedAt: "desc" },
      ],
      take: 100,
      include: { case: { select: { id: true, title: true } } },
    });
    const caseTitles = rows.map((row) => row.case?.title ?? null);
    const withPins = await Promise.all(rows.map((row) => ensureClientIntakeVoicePin(row)));
    return NextResponse.json({
      ...voicePayload,
      links: withPins.map((link, index) =>
        serializeLink(link, origin, caseTitles[index] ?? null),
      ),
    });
  }

  const rows = await prisma.clientIntakeLink.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  const withPins = await Promise.all(rows.map((row) => ensureClientIntakeVoicePin(row)));
  return NextResponse.json({
    ...voicePayload,
    links: withPins.map((link) => serializeLink(link, origin)),
  });
}

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const caseIdRaw =
    body.caseId === null || body.caseId === undefined
      ? null
      : typeof body.caseId === "string" && body.caseId.trim()
        ? body.caseId.trim()
        : null;

  const parsed = createInviteSchema.safeParse({
    label: typeof body.label === "string" ? body.label : "",
    clientEmail: typeof body.clientEmail === "string" ? body.clientEmail : "",
    caseId: caseIdRaw,
    partyRole: body.partyRole === "DEFENDANT" ? "DEFENDANT" : "PLAINTIFF",
    expiresInDays:
      body.expiresInDays === null
        ? null
        : typeof body.expiresInDays === "number"
          ? body.expiresInDays
          : undefined,
  });

  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? "Invalid intake invite.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const { label, clientEmail, partyRole } = parsed.data;
  const caseId = caseIdRaw;

  let expiresAt: Date | null = null;
  const expiresInDays =
    typeof body.expiresInDays === "number"
      ? body.expiresInDays
      : parsed.data.expiresInDays;
  if (typeof expiresInDays === "number" && expiresInDays > 0) {
    expiresAt = new Date(Date.now() + expiresInDays * 86_400_000);
  }

  const normalizedEmail = normalizeClientIntakeEmail(clientEmail);
  const origin = req.nextUrl.origin;

  try {
    const existing = await findActiveLawyerIntakeInvite({
      organizationId: session.orgId,
      clientEmail: normalizedEmail,
      caseId,
    });

    let link = existing;
    let deduplicated = false;

    if (link) {
      deduplicated = true;
      const trimmedLabel = label.trim();
      const patch: { label?: string; expiresAt?: Date | null } = {};
      if (trimmedLabel && trimmedLabel !== (link.label ?? "")) {
        patch.label = trimmedLabel;
      }
      if (body.expiresInDays !== undefined) {
        patch.expiresAt = expiresAt;
      }
      if (Object.keys(patch).length > 0) {
        link = await prisma.clientIntakeLink.update({
          where: { id: link.id },
          data: patch,
        });
      }
    } else {
      link = await createClientIntakeLink({
        organizationId: session.orgId,
        createdByUserId: session.id,
        createdByEmail: session.email,
        access: session,
        caseId,
        label,
        clientEmail: normalizedEmail,
        partyRole: partyRole as PartyRole,
        expiresAt,
      });

      await logAnalyticsEvent(session.orgId, session.id, "intake.client_link_created", {
        caseId,
        linkId: link.id,
      });
    }

    link = await ensureClientIntakeVoicePin(link);
    const url = clientIntakeAbsoluteUrl(link.token, origin);

    const sendResult = await sendLawyerClientIntakeInviteEmail({
      session,
      link,
      toEmail: normalizedEmail,
      origin,
    });

    const emailSent = sendResult.ok;
    let emailError: string | undefined;
    if (!sendResult.ok) {
      emailError = sendResult.error;
    }

    return NextResponse.json({
      link: { ...link, url },
      emailSent,
      emailError,
      deduplicated,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "Case not found") {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    console.error("Create client intake link:", error);
    return NextResponse.json({ error: "Failed to create intake invite" }, { status: 500 });
  }
}