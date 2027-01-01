import { after, NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth/session-from-request";
import { caseByIdWhere } from "@/lib/cases/case-access";
import { prisma } from "@/lib/prisma";
import {
  clientIntakeAbsoluteUrl,
  createClientIntakeLink,
} from "@/lib/client-intake/create-link";
import { logAnalyticsEvent } from "@/lib/analytics/log-event";
import type {
  ClientIntakeKind,
  ClientIntakeLinkSource,
  PartyRole,
  Prisma,
} from "@prisma/client";
import { CLIENT_INTAKE_KINDS, isClientIntakeKind } from "@/lib/client-intake/intake-kind";
import {
  isTwilioVoiceConfigured,
  twilioIntakeWebhookUrl,
} from "@/lib/client-intake/voice-config";
import { ensureClientIntakeVoicePin } from "@/lib/client-intake/ensure-voice-pin";
import {
  clientIntakeInboxVoicePayload,
  firmVisibleClientIntakeLinksWhere,
  listClientIntakeInboxLinks,
} from "@/lib/client-intake/inbox-links";
import {
  computeRenewedIntakeExpiry,
  findActiveLawyerIntakeInvite,
  findReusableSubmittedIntakeForCase,
  normalizeClientIntakeEmail,
} from "@/lib/client-intake/dedupe";
import { sendLawyerClientIntakeInviteEmail } from "@/lib/client-intake/send-invite-email";
import { z } from "zod";

const createInviteSchema = z.object({
  label: z.string().trim().min(1, "Enter the client's name."),
  clientEmail: z.string().trim().email("Enter a valid client email address."),
  caseId: z.union([z.string().trim().min(1), z.null()]).optional(),
  kind: z.enum(CLIENT_INTAKE_KINDS).optional(),
  partyRole: z.enum(["PLAINTIFF", "DEFENDANT"]).optional(),
  expiresInDays: z.union([z.number().int().positive(), z.null()]).optional(),
  forceNew: z.boolean().optional(),
});

const shareLinkSelect = {
  id: true,
  organizationId: true,
  caseId: true,
  token: true,
  kind: true,
  voicePin: true,
  label: true,
  clientName: true,
  clientEmail: true,
  clientPhone: true,
  partyRole: true,
  status: true,
  source: true,
  intakePhase: true,
  expiresAt: true,
  revokedAt: true,
  completedAt: true,
  lastAccessedAt: true,
  createdByUserId: true,
  createdByEmail: true,
  createdAt: true,
  updatedAt: true,
} as const;

function serializeLink<T extends { token: string }>(
  link: T,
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
    AND: [firmVisibleClientIntakeLinksWhere()],
  };

  const voicePayload = await clientIntakeInboxVoicePayload();

  if (inboxMode) {
    const links = await listClientIntakeInboxLinks(session.orgId, origin, {
      caseId: caseIdParam ?? undefined,
    });
    return NextResponse.json({
      ...voicePayload,
      links,
    });
  }

  const rows = await prisma.clientIntakeLink.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 50,
    select: shareLinkSelect,
  });
  const withPins = (await isTwilioVoiceConfigured())
    ? await Promise.all(rows.map((row) => ensureClientIntakeVoicePin(row)))
    : rows;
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
    kind: isClientIntakeKind(body.kind) ? body.kind : undefined,
    partyRole: body.partyRole === "DEFENDANT" ? "DEFENDANT" : "PLAINTIFF",
    expiresInDays:
      body.expiresInDays === null
        ? null
        : typeof body.expiresInDays === "number"
          ? body.expiresInDays
          : undefined,
    forceNew: body.forceNew === true ? true : undefined,
  });

  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? "Invalid intake invite.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const { label, clientEmail, partyRole, forceNew } = parsed.data;
  const kind: ClientIntakeKind = parsed.data.kind ?? "CLIENT";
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
    if (caseId) {
      const matter = await prisma.case.findFirst({
        where: caseByIdWhere(session, caseId),
        select: { id: true },
      });
      if (!matter) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }
    }

    const existingActive = await findActiveLawyerIntakeInvite({
      organizationId: session.orgId,
      clientEmail: normalizedEmail,
      caseId,
      kind,
    });

    const existingSubmitted =
      !existingActive && caseId && !forceNew
        ? await findReusableSubmittedIntakeForCase({
            organizationId: session.orgId,
            caseId,
            clientEmail: normalizedEmail,
            kind,
          })
        : null;

    let link: Awaited<ReturnType<typeof createClientIntakeLink>>;
    let deduplicated = false;
    let reusedSubmitted = false;

    if (existingActive) {
      link = existingActive;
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
    } else if (existingSubmitted) {
      link = existingSubmitted;
      deduplicated = true;
      reusedSubmitted = true;
      const nextExpiresAt = computeRenewedIntakeExpiry(
        existingSubmitted.expiresAt,
        body.expiresInDays !== undefined ? (expiresInDays ?? null) : undefined,
      );
      const patch: {
        expiresAt?: Date | null;
        clientEmail?: string;
        label?: string;
      } = {};
      if ((nextExpiresAt?.getTime() ?? null) !== (existingSubmitted.expiresAt?.getTime() ?? null)) {
        patch.expiresAt = nextExpiresAt;
      }
      if (!existingSubmitted.clientEmail?.trim()) {
        patch.clientEmail = normalizedEmail;
      }
      if (!existingSubmitted.label?.trim() && label.trim()) {
        patch.label = label.trim();
      }
      if (Object.keys(patch).length > 0) {
        link = await prisma.clientIntakeLink.update({
          where: { id: existingSubmitted.id },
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
        kind,
        label,
        clientEmail: normalizedEmail,
        partyRole: partyRole as PartyRole,
        expiresAt,
      });

      const createdLinkId = link.id;
      const logCreated = () =>
        logAnalyticsEvent(session.orgId, session.id, "intake.client_link_created", {
          caseId,
          linkId: createdLinkId,
        });
      try {
        after(logCreated);
      } catch {
        void logCreated();
      }
    }

    if (!reusedSubmitted) {
      link = await ensureClientIntakeVoicePin(link);
    }
    const url = clientIntakeAbsoluteUrl(link.token, origin);

    const sendResult = await sendLawyerClientIntakeInviteEmail({
      session,
      link,
      toEmail: normalizedEmail,
      origin,
      firmName: session.orgName,
      purpose: reusedSubmitted ? "document_upload" : "intake",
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
      reusedSubmitted,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "Case not found") {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    console.error("Create client intake link:", error);
    return NextResponse.json({ error: "Failed to create intake invite" }, { status: 500 });
  }
}