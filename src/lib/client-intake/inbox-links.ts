import type {
  ClientIntakeKind,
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
import { formatCaseCaptionTitle } from "@/lib/legal/case-caption";

export type SerializedInboxLink = {
  id: string;
  url: string;
  kind: ClientIntakeKind;
  label: string | null;
  clientName: string | null;
  clientEmail: string | null;
  clientPhone: string | null;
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
  kind: ClientIntakeKind;
  label: string | null;
  clientName: string | null;
  clientEmail: string | null;
  clientPhone: string | null;
  status: ClientIntakeLinkStatus;
  source: ClientIntakeLinkSource;
  revokedAt: Date | null;
  expiresAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  caseId: string | null;
  case: {
    title: string;
    plaintiff: string | null;
    defendant: string | null;
    opposingParty: string | null;
  } | null;
};

function serializeInboxLink(
  link: InboxLinkRow,
  origin: string,
): SerializedInboxLink {
  return {
    id: link.id,
    url: clientIntakeAbsoluteUrl(link.token, origin),
    kind: link.kind,
    label: link.label,
    clientName: link.clientName,
    clientEmail: link.clientEmail,
    clientPhone: link.clientPhone,
    status: link.status,
    source: link.source,
    revokedAt: link.revokedAt?.toISOString() ?? null,
    expiresAt: link.expiresAt?.toISOString() ?? null,
    completedAt: link.completedAt?.toISOString() ?? null,
    createdAt: link.createdAt.toISOString(),
    updatedAt: link.updatedAt.toISOString(),
    caseId: link.caseId,
    caseTitle: link.case ? formatCaseCaptionTitle(link.case) : null,
  };
}

/**
 * Prisma visibility filter for law-firm-facing intake queries.
 * - Lawyer-initiated links (`source: "LAWYER"`) are always visible (open invitations + submitted).
 * - Public firm portal links (`source: "FIRM_PORTAL"`) remain hidden until the client actually
 *   completes and submits all details (`status: "COMPLETED"` and `completedAt` set).
 */
export function firmVisibleClientIntakeLinksWhere(): Prisma.ClientIntakeLinkWhereInput {
  return {
    OR: [
      { source: "LAWYER" },
      {
        source: "FIRM_PORTAL",
        status: "COMPLETED",
        completedAt: { not: null },
      },
    ],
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
    AND: [firmVisibleClientIntakeLinksWhere()],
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
      kind: true,
      label: true,
      clientName: true,
      clientEmail: true,
      clientPhone: true,
      status: true,
      source: true,
      revokedAt: true,
      expiresAt: true,
      completedAt: true,
      createdAt: true,
      updatedAt: true,
      caseId: true,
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