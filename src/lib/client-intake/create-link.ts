import type { ClientIntakeLinkSource, PartyRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { generateClientIntakeToken } from "@/lib/client-intake/token";
import { allocateClientIntakeVoicePin } from "@/lib/client-intake/voice-pin";

export type CreateClientIntakeLinkInput = {
  organizationId: string;
  createdByUserId: string;
  createdByEmail: string;
  caseId?: string | null;
  label?: string | null;
  partyRole?: PartyRole;
  expiresAt?: Date | null;
  source?: ClientIntakeLinkSource;
};

export async function createClientIntakeLink(input: CreateClientIntakeLinkInput) {
  if (input.caseId) {
    const matter = await prisma.case.findFirst({
      where: { id: input.caseId, organizationId: input.organizationId },
      select: { id: true, partyRole: true },
    });
    if (!matter) throw new Error("Case not found");
  }

  const token = generateClientIntakeToken();
  const voicePin = await allocateClientIntakeVoicePin();
  return prisma.clientIntakeLink.create({
    data: {
      organizationId: input.organizationId,
      caseId: input.caseId ?? null,
      token,
      voicePin,
      label: input.label?.trim() || null,
      partyRole: input.partyRole ?? "PLAINTIFF",
      expiresAt: input.expiresAt ?? null,
      createdByUserId: input.createdByUserId,
      createdByEmail: input.createdByEmail,
      source: input.source ?? "LAWYER",
    },
  });
}

export function clientIntakePublicPath(token: string): string {
  return `/intake/${token}`;
}

export function clientIntakeAbsoluteUrl(token: string, requestOrigin?: string): string {
  const path = clientIntakePublicPath(token);
  if (requestOrigin) return `${requestOrigin.replace(/\/$/, "")}${path}`;
  const site =
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ??
    process.env.VERCEL_URL?.replace(/\/$/, "")
      ? `https://${process.env.VERCEL_URL}`
      : "";
  return site ? `${site}${path}` : path;
}