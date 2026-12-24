import type { ClientIntakeLink } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export type ValidClientIntakeLink = ClientIntakeLink;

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

export function clientIntakeLinkError(
  link: ClientIntakeLink | null,
): "not_found" | "revoked" | "expired" | "completed" | null {
  if (!link) return "not_found";
  if (link.revokedAt) return "revoked";
  if (link.expiresAt && link.expiresAt.getTime() < Date.now()) return "expired";
  if (link.status === "COMPLETED" && link.intakePhase === "complete") {
    return "completed";
  }
  return null;
}