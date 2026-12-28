import type {
  ClientIntakeLinkSource,
  ClientIntakeLinkStatus,
  Prisma,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  clientIntakeAbsoluteUrl,
} from "@/lib/client-intake/create-link";
import { ensureClientIntakeVoicePin } from "@/lib/client-intake/ensure-voice-pin";
import {
  getTwilioPhoneNumber,
  isTwilioVoiceConfigured,
} from "@/lib/client-intake/voice-config";

export type SerializedInboxLink = {
  id: string;
  url: string;
  label: string | null;
  clientEmail: string | null;
  status: ClientIntakeLinkStatus;
  source: ClientIntakeLinkSource;
  revokedAt: string | null;
  expiresAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  caseId: string | null;
  caseTitle: string | null;
};

function serializeInboxLink(
  link: Awaited<ReturnType<typeof ensureClientIntakeVoicePin>>,
  origin: string,
  caseTitle?: string | null,
): SerializedInboxLink {
  return {
    id: link.id,
    url: clientIntakeAbsoluteUrl(link.token, origin),
    label: link.label,
    clientEmail: link.clientEmail,
    status: link.status,
    source: link.source,
    revokedAt: link.revokedAt?.toISOString() ?? null,
    expiresAt: link.expiresAt?.toISOString() ?? null,
    completedAt: link.completedAt?.toISOString() ?? null,
    createdAt: link.createdAt.toISOString(),
    updatedAt: link.updatedAt.toISOString(),
    caseId: link.caseId,
    caseTitle: caseTitle ?? null,
  };
}

export async function listClientIntakeInboxLinks(
  organizationId: string,
  origin: string,
  options?: { caseId?: string },
): Promise<SerializedInboxLink[]> {
  const where: Prisma.ClientIntakeLinkWhereInput = {
    organizationId,
    ...(options?.caseId ? { caseId: options.caseId } : {}),
  };

  const rows = await prisma.clientIntakeLink.findMany({
    where,
    orderBy: [
      { completedAt: { sort: "desc", nulls: "last" } },
      { updatedAt: "desc" },
    ],
    take: 100,
    include: { case: { select: { id: true, title: true } } },
  });

  const voiceConfigured = isTwilioVoiceConfigured();
  const links = voiceConfigured
    ? await Promise.all(rows.map((row) => ensureClientIntakeVoicePin(row)))
    : rows;

  return links.map((link, index) =>
    serializeInboxLink(link, origin, rows[index]?.case?.title ?? null),
  );
}

export function clientIntakeInboxVoicePayload() {
  return {
    voice: {
      enabled: isTwilioVoiceConfigured(),
      phoneNumber: getTwilioPhoneNumber(),
    },
  };
}