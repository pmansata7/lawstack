import { caseByIdWhere, type CaseAccessSession } from "@/lib/cases/case-access";
import type { ClientIntakeLink } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { clientIntakeAbsoluteUrl } from "@/lib/client-intake/create-link";
import { logAnalyticsEvent } from "@/lib/analytics/log-event";
import {
  getTwilioPhoneNumber,
  isTwilioVoiceConfigured,
} from "@/lib/client-intake/voice-config";
import { sendClientIntakeInviteEmail } from "@/lib/email/senders";

export async function sendLawyerClientIntakeInviteEmail(params: {
  session: CaseAccessSession;
  link: ClientIntakeLink;
  toEmail: string;
  origin: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const { session, link, toEmail, origin } = params;
  const url = clientIntakeAbsoluteUrl(link.token, origin);

  const [org, matter] = await Promise.all([
    prisma.organization.findUnique({
      where: { id: session.orgId },
      select: { name: true },
    }),
    link.caseId
      ? prisma.case.findFirst({
          where: caseByIdWhere(session, link.caseId),
          select: { title: true },
        })
      : Promise.resolve(null),
  ]);

  const sendResult = await sendClientIntakeInviteEmail({
    to: toEmail,
    firmName: org?.name ?? "Your law firm",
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
    await logAnalyticsEvent(session.orgId, session.id, "intake.client_link_emailed", {
      caseId: link.caseId,
      linkId: link.id,
    });
    return { ok: true };
  }

  return { ok: false, error: sendResult.error };
}