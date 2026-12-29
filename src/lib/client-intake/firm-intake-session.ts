import { cookies } from "next/headers";
import type { Organization } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createClientIntakeLink } from "@/lib/client-intake/create-link";
import { getClientIntakeLinkMetaByToken } from "@/lib/client-intake/validate-link";
import { checkRateLimit } from "@/lib/rate-limit";

export const FIRM_INTAKE_COOKIE = "ls_firm_intake_token";

const FIRM_PORTAL_ACTOR = {
  createdByUserId: "firm-portal",
  createdByEmail: "firm-portal@intake.lawstack",
} as const;

export async function getOrganizationForPublicFirmIntake(slug: string) {
  const normalized = slug.trim().toLowerCase();
  return prisma.organization.findFirst({
    where: {
      intakeSlug: normalized,
      publicIntakeEnabled: true,
    },
    select: { id: true, name: true, intakeSlug: true, publicIntakeEnabled: true },
  });
}

function linkUsableForFirmSession(
  link: Awaited<ReturnType<typeof getClientIntakeLinkMetaByToken>>,
  organizationId: string,
): boolean {
  if (!link) return false;
  if (link.organizationId !== organizationId) return false;
  if (link.source !== "FIRM_PORTAL") return false;
  if (link.revokedAt) return false;
  if (link.expiresAt && link.expiresAt.getTime() < Date.now()) return false;
  if (link.status === "COMPLETED" && link.intakePhase === "complete") return false;
  return true;
}

export class FirmIntakeRateLimitError extends Error {
  readonly retryAfterSec: number;

  constructor(retryAfterSec = 60) {
    super("rate_limited");
    this.name = "FirmIntakeRateLimitError";
    this.retryAfterSec = retryAfterSec;
  }
}

export async function findUsableFirmIntakeTokenForOrg(
  organizationId: string,
  existingToken?: string | null,
): Promise<string | null> {
  const existing = existingToken?.trim();
  if (!existing) return null;
  const link = await getClientIntakeLinkMetaByToken(existing);
  return linkUsableForFirmSession(link, organizationId) ? link!.token : null;
}

export async function resolveFirmIntakeTokenForOrg(
  org: Pick<Organization, "id" | "intakeSlug">,
  options: { clientIp?: string; existingToken?: string | null },
): Promise<string> {
  const usable = await findUsableFirmIntakeTokenForOrg(org.id, options.existingToken);
  if (usable) {
    return usable;
  }

  if (options.clientIp) {
    const slugKey = org.intakeSlug ?? org.id;
    const limit = checkRateLimit(`firm-intake-create:${slugKey}:${options.clientIp}`, 8, 3_600_000);
    if (!limit.allowed) {
      throw new FirmIntakeRateLimitError(limit.retryAfterSec ?? 60);
    }
  }

  const link = await createClientIntakeLink({
    organizationId: org.id,
    ...FIRM_PORTAL_ACTOR,
    caseId: null,
    source: "FIRM_PORTAL",
  });

  return link.token;
}

export async function readFirmIntakeCookieToken(): Promise<string | null> {
  const jar = await cookies();
  const value = jar.get(FIRM_INTAKE_COOKIE)?.value?.trim();
  return value || null;
}

export function firmIntakeCookieOptions(maxAgeSec = 60 * 60 * 24 * 14) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSec,
  };
}