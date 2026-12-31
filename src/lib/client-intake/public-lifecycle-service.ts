import type { ClientIntakeLink } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { clientIntakeAbsoluteUrl } from "@/lib/client-intake/create-link";
import { ensureClientIntakeVoicePin } from "@/lib/client-intake/ensure-voice-pin";
import {
  getTwilioPhoneNumber,
  isTwilioVoiceConfigured,
} from "@/lib/client-intake/voice-config";
import {
  PUBLIC_INTAKE_EXPIRY_DAYS,
  PUBLIC_INTAKE_MS_PER_DAY,
  computePublicIntakeExpiresAt,
  computePublicIntakeWarningCutoff,
  daysUntilPublicIntakeDeletion,
} from "@/lib/client-intake/public-lifecycle";
import { getEmailSiteUrl } from "@/lib/email/config";
import {
  sendPublicIntakeExpiryWarningEmail,
  sendPublicIntakeLinkEmail,
} from "@/lib/email/senders";

export async function sendPublicIntakeContinuationEmail(params: {
  link: Pick<
    ClientIntakeLink,
    "id" | "token" | "organizationId" | "clientName" | "clientEmail" | "expiresAt" | "voicePin"
  >;
  firmName?: string | null;
  origin?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const toEmail = params.link.clientEmail?.trim();
  if (!toEmail) {
    return { ok: false, error: "Client email is required." };
  }

  const siteUrl = (params.origin?.trim() || getEmailSiteUrl()).replace(/\/$/, "");
  const [org, voiceEnabled] = await Promise.all([
    params.firmName
      ? Promise.resolve({ name: params.firmName })
      : prisma.organization.findUnique({
          where: { id: params.link.organizationId },
          select: { name: true },
        }),
    isTwilioVoiceConfigured(),
  ]);

  let voicePin = params.link.voicePin;
  if (voiceEnabled && !voicePin) {
    const withPin = await ensureClientIntakeVoicePin(params.link);
    voicePin = withPin.voicePin;
  }

  const expiresAt = params.link.expiresAt ?? computePublicIntakeExpiresAt();
  const intakeUrl = clientIntakeAbsoluteUrl(params.link.token, siteUrl);

  const sendResult = await sendPublicIntakeLinkEmail({
    to: toEmail,
    firmName: org?.name ?? "Your law firm",
    intakeUrl,
    clientName: params.link.clientName,
    expiresAt,
    voicePhoneNumber: voiceEnabled ? await getTwilioPhoneNumber() : null,
    voicePin: voiceEnabled ? voicePin : null,
    siteUrl,
  });

  if (!sendResult.ok) {
    return { ok: false, error: sendResult.error };
  }

  await prisma.clientIntakeLink.update({
    where: { id: params.link.id },
    data: {
      publicLinkEmailSentAt: new Date(),
      ...(params.link.expiresAt ? {} : { expiresAt }),
    },
    select: { id: true },
  });

  return { ok: true };
}

export interface PublicIntakeLifecycleRunResult {
  warningsChecked: number;
  warningsSent: number;
  warningErrors: number;
  deletedCount: number;
  ranAt: string;
}

const WARNING_BATCH_LIMIT = 100;
const WARNING_CONCURRENCY = 5;

/**
 * Daily lifecycle sweep for unfinished public firm portal intakes (`source = FIRM_PORTAL`):
 * 1. Emails a 7-day deletion warning to prospective clients whose unfinished draft will be
 *    deleted within 7 days (once per draft, recorded via `expiryWarningSentAt`).
 * 2. Permanently deletes unfinished public intake drafts once their 30-day window has elapsed.
 *
 * Completed intakes (`status === "COMPLETED"` or linked to a matter) are never warned or deleted.
 */
export async function runPublicIntakeLifecycle(options?: {
  now?: Date;
  siteUrl?: string;
}): Promise<PublicIntakeLifecycleRunResult> {
  const now = options?.now ?? new Date();
  const nowMs = now.getTime();
  const warningCutoff = computePublicIntakeWarningCutoff(nowMs);
  const legacyExpiredCutoff = new Date(
    nowMs - PUBLIC_INTAKE_EXPIRY_DAYS * PUBLIC_INTAKE_MS_PER_DAY,
  );
  const siteUrl = (options?.siteUrl?.trim() || getEmailSiteUrl()).replace(/\/$/, "");

  const warningCandidates = await prisma.clientIntakeLink.findMany({
    where: {
      source: "FIRM_PORTAL",
      status: { not: "COMPLETED" },
      OR: [{ caseId: null }, { uploadMatterProvisionedAt: { not: null } }],
      revokedAt: null,
      clientEmail: { not: null },
      expiryWarningSentAt: null,
      expiresAt: {
        gt: now,
        lte: warningCutoff,
      },
    },
    orderBy: { expiresAt: "asc" },
    take: WARNING_BATCH_LIMIT,
    select: {
      id: true,
      token: true,
      clientName: true,
      clientEmail: true,
      expiresAt: true,
      organization: { select: { name: true } },
    },
  });

  let warningsSent = 0;
  let warningErrors = 0;

  for (let i = 0; i < warningCandidates.length; i += WARNING_CONCURRENCY) {
    const chunk = warningCandidates.slice(i, i + WARNING_CONCURRENCY);
    await Promise.all(
      chunk.map(async (row) => {
        const recipient = row.clientEmail?.trim();
        if (!recipient || !row.expiresAt) return;

        const daysRemaining = daysUntilPublicIntakeDeletion(row.expiresAt, nowMs);
        const intakeUrl = clientIntakeAbsoluteUrl(row.token, siteUrl);

        try {
          const result = await sendPublicIntakeExpiryWarningEmail({
            to: recipient,
            firmName: row.organization.name,
            intakeUrl,
            clientName: row.clientName,
            expiresAt: row.expiresAt,
            daysRemaining,
            siteUrl,
          });

          if (!result.ok) {
            warningErrors += 1;
            console.warn("[public-intake-lifecycle] 7-day warning email skipped/failed", {
              linkId: row.id,
              error: result.error,
            });
            return;
          }

          await prisma.clientIntakeLink.updateMany({
            where: { id: row.id, expiryWarningSentAt: null },
            data: { expiryWarningSentAt: now },
          });
          warningsSent += 1;
        } catch (err) {
          warningErrors += 1;
          console.error("[public-intake-lifecycle] 7-day warning email threw", {
            linkId: row.id,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }),
    );
  }

  const expiredDraftWhere = {
    source: "FIRM_PORTAL" as const,
    status: { not: "COMPLETED" as const },
    AND: [
      { OR: [{ caseId: null }, { uploadMatterProvisionedAt: { not: null } }] },
      {
        OR: [
          { expiresAt: { lte: now } },
          {
            expiresAt: null,
            createdAt: { lte: legacyExpiredCutoff },
          },
        ],
      },
    ],
  };

  const expiredDrafts = await prisma.clientIntakeLink.findMany({
    where: expiredDraftWhere,
    select: { id: true, caseId: true, uploadMatterProvisionedAt: true },
  });

  const caseIdsToDelete = expiredDrafts
    .filter((row) => row.uploadMatterProvisionedAt && row.caseId)
    .map((row) => row.caseId as string);

  if (caseIdsToDelete.length > 0) {
    await prisma.case.deleteMany({
      where: { id: { in: caseIdsToDelete } },
    });
  }

  const deleted = await prisma.clientIntakeLink.deleteMany({
    where: expiredDraftWhere,
  });

  return {
    warningsChecked: warningCandidates.length,
    warningsSent,
    warningErrors,
    deletedCount: deleted.count,
    ranAt: now.toISOString(),
  };
}
