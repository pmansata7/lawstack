import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionFromRequest } from "@/lib/auth/session-from-request";
import { prisma } from "@/lib/prisma";
import { clientIntakeAbsoluteUrl } from "@/lib/client-intake/create-link";
import { ensureClientIntakeVoicePin } from "@/lib/client-intake/ensure-voice-pin";
import {
  computeRenewedIntakeExpiry,
  normalizeClientIntakeEmail,
} from "@/lib/client-intake/dedupe-helpers";
import {
  getTwilioPhoneNumber,
  isTwilioVoiceConfigured,
} from "@/lib/client-intake/voice-config";
import { logAnalyticsEvent } from "@/lib/analytics/log-event";
import { firmVisibleClientIntakeLinksWhere } from "@/lib/client-intake/inbox-links";
import { sendClientIntakeInviteEmail } from "@/lib/email/senders";
import { intakeKindLabel } from "@/lib/client-intake/intake-kind";
import { formatCaseCaptionTitle } from "@/lib/legal/case-caption";

const sendInviteSchema = z.object({
  email: z.string().trim().email("Enter a valid client email address."),
  clientName: z.string().trim().max(120).optional().nullable(),
  expiresInDays: z.union([z.number().int().positive(), z.null()]).optional(),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ linkId: string }> },
) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { linkId } = await params;
  const rawBody = await req.json().catch(() => null);
  const parsed = sendInviteSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid email address." },
      { status: 400 },
    );
  }

  const link = await prisma.clientIntakeLink.findFirst({
    where: {
      id: linkId,
      organizationId: session.orgId,
      AND: [firmVisibleClientIntakeLinksWhere()],
    },
    select: {
      id: true,
      token: true,
      voicePin: true,
      kind: true,
      label: true,
      clientName: true,
      clientEmail: true,
      caseId: true,
      status: true,
      revokedAt: true,
      expiresAt: true,
      organization: { select: { name: true } },
      case: {
        select: {
          title: true,
          plaintiff: true,
          defendant: true,
          opposingParty: true,
        },
      },
    },
  });

  if (!link) {
    return NextResponse.json({ error: "Intake link not found." }, { status: 404 });
  }
  if (link.revokedAt) {
    return NextResponse.json(
      { error: "This intake link has been revoked." },
      { status: 400 },
    );
  }

  const isDocumentUpload = link.status === "COMPLETED";
  if (isDocumentUpload && !link.caseId) {
    return NextResponse.json(
      { error: "This intake link is not linked to a matter for document uploads." },
      { status: 400 },
    );
  }

  const normalizedEmail = normalizeClientIntakeEmail(parsed.data.email);
  const nextExpiresAt = computeRenewedIntakeExpiry(
    link.expiresAt,
    parsed.data.expiresInDays,
  );
  const expiryChanged =
    (nextExpiresAt?.getTime() ?? null) !== (link.expiresAt?.getTime() ?? null);
  const shouldBackfillEmail = !link.clientEmail?.trim();

  if (expiryChanged || shouldBackfillEmail) {
    await prisma.clientIntakeLink.update({
      where: { id: link.id },
      data: {
        ...(expiryChanged ? { expiresAt: nextExpiresAt } : {}),
        ...(shouldBackfillEmail ? { clientEmail: normalizedEmail } : {}),
      },
      select: { id: true },
    });
  }

  const linkWithPin = isDocumentUpload ? link : await ensureClientIntakeVoicePin(link);
  const origin = req.nextUrl.origin;
  const intakeUrl = clientIntakeAbsoluteUrl(linkWithPin.token, origin);
  const includeVoice = !isDocumentUpload && (await isTwilioVoiceConfigured());

  const result = await sendClientIntakeInviteEmail({
    to: normalizedEmail,
    firmName: link.organization.name,
    intakeUrl,
    clientName: parsed.data.clientName ?? link.clientName ?? link.label,
    caseTitle: link.case ? formatCaseCaptionTitle(link.case) : null,
    intakeKindLabel: link.kind !== "CLIENT" ? intakeKindLabel[link.kind] : null,
    attorneyEmail: session.email,
    expiresAt: nextExpiresAt,
    voicePhoneNumber: includeVoice ? await getTwilioPhoneNumber() : null,
    voicePin: includeVoice ? linkWithPin.voicePin : null,
    purpose: isDocumentUpload ? "document_upload" : "intake",
    siteUrl: origin,
  });

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.skipped ? 503 : 502 },
    );
  }

  const logEmailed = () =>
    logAnalyticsEvent(
      session.orgId,
      session.id,
      isDocumentUpload
        ? "intake.client_upload_link_emailed"
        : "intake.client_link_emailed",
      {
        linkId: link.id,
        caseId: link.caseId,
      },
    );
  try {
    after(logEmailed);
  } catch {
    void logEmailed();
  }

  return NextResponse.json({
    ok: true,
    id: result.id,
    purpose: isDocumentUpload ? "document_upload" : "intake",
    expiresAt: nextExpiresAt?.toISOString() ?? null,
  });
}
