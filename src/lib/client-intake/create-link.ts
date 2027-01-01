import {
  Prisma,
  type ClientIntakeKind,
  type ClientIntakeLinkSource,
  type PartyRole,
} from "@prisma/client";
import { caseByIdWhere, type CaseAccessSession } from "@/lib/cases/case-access";
import { prisma } from "@/lib/prisma";
import { generateClientIntakeToken } from "@/lib/client-intake/token";
import { generateCandidateVoicePin } from "@/lib/client-intake/voice-pin";

export type CreateClientIntakeLinkInput = {
  organizationId: string;
  createdByUserId: string;
  createdByEmail: string;
  /** Required when caseId is set so matter ACLs are enforced. */
  access?: CaseAccessSession;
  caseId?: string | null;
  kind?: ClientIntakeKind;
  label?: string | null;
  clientName?: string | null;
  clientEmail?: string | null;
  clientPhone?: string | null;
  partyRole?: PartyRole;
  expiresAt?: Date | null;
  source?: ClientIntakeLinkSource;
};

export async function createClientIntakeLink(input: CreateClientIntakeLinkInput) {
  if (input.caseId) {
    if (!input.access) {
      throw new Error("Case access context is required");
    }
    const matter = await prisma.case.findFirst({
      where: caseByIdWhere(input.access, input.caseId),
      select: { id: true },
    });
    if (!matter) throw new Error("Case not found");
  }

  const token = generateClientIntakeToken();
  const baseData = {
    organizationId: input.organizationId,
    caseId: input.caseId ?? null,
    kind: input.kind ?? "CLIENT",
    token,
    label: input.label?.trim() || input.clientName?.trim() || null,
    clientName: input.clientName?.trim() || null,
    clientEmail: input.clientEmail?.trim()
      ? input.clientEmail.trim().toLowerCase()
      : null,
    clientPhone: input.clientPhone?.trim() || null,
    partyRole: input.partyRole ?? "PLAINTIFF",
    expiresAt: input.expiresAt ?? null,
    createdByUserId: input.createdByUserId,
    createdByEmail: input.createdByEmail,
    source: input.source ?? "LAWYER",
  };

  for (let attempt = 0; attempt < 12; attempt++) {
    const voicePin = generateCandidateVoicePin();
    try {
      return await prisma.clientIntakeLink.create({
        data: { ...baseData, voicePin },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        const target = error.meta?.target;
        const isPinCollision = Array.isArray(target)
          ? target.some((f) => String(f).includes("voice_pin") || String(f).includes("voicePin"))
          : typeof target === "string"
            ? target.includes("voice_pin") || target.includes("voicePin")
            : false;
        if (isPinCollision) continue;
      }
      throw error;
    }
  }

  throw new Error("Could not allocate voice intake pin");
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