import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionFromRequest } from "@/lib/auth/session-from-request";
import { prisma } from "@/lib/prisma";
import { clientIntakeAbsoluteUrl } from "@/lib/client-intake/create-link";
import { ensureClientIntakeVoicePin } from "@/lib/client-intake/ensure-voice-pin";
import {
  getTwilioPhoneNumber,
  isTwilioVoiceConfigured,
} from "@/lib/client-intake/voice-config";
import { logAnalyticsEvent } from "@/lib/analytics/log-event";
import { sendClientIntakeInviteEmail } from "@/lib/email/senders";

const sendInviteSchema = z.object({
  email: z.string().trim().email("Enter a valid client email address."),
  clientName: z.string().trim().max(120).optional().nullable(),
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
    where: { id: linkId, organizationId: session.orgId },
    select: {
      id: true,
      token: true,
      voicePin: true,
      label: true,
      caseId: true,
      status: true,
      revokedAt: true,
      expiresAt: true,
      organization: { select: { name: true } },
      case: { select: { title: true } },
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
  if (link.status === "COMPLETED") {
    return NextResponse.json(
      { error: "This intake link has already been submitted." },
      { status: 400 },
    );
  }

  const linkWithPin = await ensureClientIntakeVoicePin(link);
  const origin = req.nextUrl.origin;
  const intakeUrl = clientIntakeAbsoluteUrl(linkWithPin.token, origin);

  const result = await sendClientIntakeInviteEmail({
    to: parsed.data.email,
    firmName: link.organization.name,
    intakeUrl,
    clientName: parsed.data.clientName ?? link.label,
    caseTitle: link.case?.title ?? null,
    attorneyEmail: session.email,
    expiresAt: link.expiresAt,
    voicePhoneNumber: (await isTwilioVoiceConfigured())
      ? await getTwilioPhoneNumber()
      : null,
    voicePin: (await isTwilioVoiceConfigured()) ? linkWithPin.voicePin : null,
    siteUrl: origin,
  });

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.skipped ? 503 : 502 },
    );
  }

  const logEmailed = () =>
    logAnalyticsEvent(session.orgId, session.id, "intake.client_link_emailed", {
      linkId: link.id,
      caseId: link.caseId,
    });
  try {
    after(logEmailed);
  } catch {
    void logEmailed();
  }

  return NextResponse.json({ ok: true, id: result.id });
}
