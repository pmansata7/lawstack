import { after } from "next/server";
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
import { intakeKindLabel } from "@/lib/client-intake/intake-kind";

export async function sendLawyerClientIntakeInviteEmail(params: {
  session: CaseAccessSession;
  link: ClientIntakeLink;
  toEmail: string;
  origin: string;
  firmName?: string | null;
  purpose?: "intake" | "document_upload";
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const { session, link, toEmail, origin } = params;
  const purpose = params.purpose ?? (link.status === "COMPLETED" ? "document_upload" : "intake");
  const url = clientIntakeAbsoluteUrl(link.token, origin);

  const [org, matter] = await Promise.all([
    params.firmName
      ? Promise.resolve({ name: params.firmName })
      : prisma.organization.findUnique({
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

  const includeVoice = purpose === "intake" && (await isTwilioVoiceConfigured());
  const sendResult = await sendClientIntakeInviteEmail({
    to: toEmail,
    firmName: org?.name ?? "Your law firm",
    intakeUrl: url,
    clientName: link.clientName ?? link.label,
    caseTitle: matter?.title ?? null,
    intakeKindLabel: link.kind !== "CLIENT" ? intakeKindLabel[link.kind] : null,
    attorneyEmail: session.email,
    expiresAt: link.expiresAt,
    voicePhoneNumber: includeVoice ? await getTwilioPhoneNumber() : null,
    voicePin: includeVoice ? link.voicePin : null,
    purpose,
    siteUrl: origin,
  });

  if (sendResult.ok) {
    const logEmailed = () =>
      logAnalyticsEvent(
        session.orgId,
        session.id,
        purpose === "document_upload"
          ? "intake.client_upload_link_emailed"
          : "intake.client_link_emailed",
        {
          caseId: link.caseId,
          linkId: link.id,
        },
      );
    try {
      after(logEmailed);
    } catch {
      void logEmailed();
    }
    return { ok: true };
  }

  return { ok: false, error: sendResult.error };
}