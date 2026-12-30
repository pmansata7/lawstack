import type {
  ClientIntakeLinkSource,
  ClientIntakeLinkStatus,
  Prisma,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  clientIntakeAbsoluteUrl,
} from "@/lib/client-intake/create-link";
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

type InboxLinkRow = {
  id: string;
  token: string;
  label: string | null;
  clientEmail: string | null;
  status: ClientIntakeLinkStatus;
  source: ClientIntakeLinkSource;
  revokedAt: Date | null;
  expiresAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  caseId: string | null;
  case: { title: string } | null;
};

function serializeInboxLink(
  link: InboxLinkRow,
  origin: string,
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
    caseTitle: link.case?.title ?? null,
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
    select: {
      id: true,
      token: true,
      label: true,
      clientEmail: true,
      status: true,
      source: true,
      revokedAt: true,
      expiresAt: true,
      completedAt: true,
      createdAt: true,
      updatedAt: true,
      caseId: true,
      case: { select: { title: true } },
    },
  });

  return rows.map((row) => serializeInboxLink(row, origin));
}

export async function clientIntakeInboxVoicePayload() {
  const enabled = await isTwilioVoiceConfigured();
  return {
    voice: {
      enabled,
      phoneNumber: enabled ? await getTwilioPhoneNumber() : null,
    },
  };
}