import type { ClientIntakeLink } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export type ValidClientIntakeLink = ClientIntakeLink;

export type ClientIntakeLinkMeta = Pick<
  ClientIntakeLink,
  | "id"
  | "token"
  | "organizationId"
  | "caseId"
  | "createdByUserId"
  | "status"
  | "intakePhase"
  | "source"
  | "revokedAt"
  | "expiresAt"
  | "accessStartedAt"
  | "accessKey"
  | "clientEmail"
>;

export async function getClientIntakeLinkByToken(
  token: string,
): Promise<ValidClientIntakeLink | null> {
  const link = await prisma.clientIntakeLink.findUnique({
    where: { token },
  });
  if (!link) return null;
  if (link.revokedAt) return null;
  if (link.expiresAt && link.expiresAt.getTime() < Date.now()) return null;
  return link;
}

/**
 * Slim token lookup omitting large intake JSON blobs (messages, pendingQuestions,
 * coverage, prefill, accumulatedIntake, evidenceNeeds). Use on endpoints that only
 * need auth/status/orgId/caseId (e.g. TTS, transcription, evidence upload, cookie checks).
 */
export async function getClientIntakeLinkMetaByToken(
  token: string,
): Promise<ClientIntakeLinkMeta | null> {
  const link = await prisma.clientIntakeLink.findUnique({
    where: { token },
    select: {
      id: true,
      token: true,
      organizationId: true,
      caseId: true,
      createdByUserId: true,
      status: true,
      intakePhase: true,
      source: true,
      revokedAt: true,
      expiresAt: true,
      accessStartedAt: true,
      accessKey: true,
      clientEmail: true,
    },
  });
  if (!link) return null;
  if (link.revokedAt) return null;
  if (link.expiresAt && link.expiresAt.getTime() < Date.now()) return null;
  return link;
}

/**
 * True only when the link cannot be used at all. A completed intake is still a valid,
 * openable link, so it is deliberately not "unavailable" here.
 */
export function isIntakeLinkUnavailable(
  error: ReturnType<typeof clientIntakeLinkError>,
): boolean {
  return error === "not_found" || error === "revoked" || error === "expired";
}

export function clientIntakeLinkError(
  link:
    | Pick<ClientIntakeLink, "revokedAt" | "expiresAt" | "status" | "intakePhase">
    | null,
): "not_found" | "revoked" | "expired" | "completed" | null {
  if (!link) return "not_found";
  if (link.revokedAt) return "revoked";
  if (link.expiresAt && link.expiresAt.getTime() < Date.now()) return "expired";
  if (link.status === "COMPLETED" && link.intakePhase === "complete") {
    return "completed";
  }
  return null;
}