import { cookies } from "next/headers";
import type { Organization } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createClientIntakeLink } from "@/lib/client-intake/create-link";
import type { ClientIntakeContact } from "@/lib/client-intake/contact";
import { isFirmSessionLinkUsable } from "@/lib/client-intake/dedupe-helpers";
import {
  PUBLIC_INTAKE_COOKIE_MAX_AGE_SEC,
  computePublicIntakeExpiresAt,
} from "@/lib/client-intake/public-lifecycle";
import { getClientIntakeLinkMetaByToken } from "@/lib/client-intake/validate-link";
import { checkRateLimit } from "@/lib/rate-limit";

export const FIRM_INTAKE_COOKIE = "ls_firm_intake_token";

export const FIRM_PORTAL_ACTOR = {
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
  return isFirmSessionLinkUsable(link, organizationId) ? link!.token : null;
}

export async function resolveFirmIntakeTokenForOrg(
  org: Pick<Organization, "id" | "intakeSlug">,
  options: {
    clientIp?: string;
    existingToken?: string | null;
    forceNew?: boolean;
    contact?: ClientIntakeContact;
  },
): Promise<{ token: string; created: boolean }> {
  if (!options.forceNew && !options.contact) {
    const usable = await findUsableFirmIntakeTokenForOrg(org.id, options.existingToken);
    if (usable) {
      return { token: usable, created: false };
    }
  }

  if (!options.contact) {
    throw new Error("CONTACT_REQUIRED");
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
    label: options.contact.name,
    clientName: options.contact.name,
    clientEmail: options.contact.email,
    clientPhone: options.contact.phone,
    expiresAt: computePublicIntakeExpiresAt(),
    source: "FIRM_PORTAL",
  });

  return { token: link.token, created: true };
}

export async function readFirmIntakeCookieToken(): Promise<string | null> {
  const jar = await cookies();
  const value = jar.get(FIRM_INTAKE_COOKIE)?.value?.trim();
  return value || null;
}

export function firmIntakeCookieOptions(maxAgeSec = PUBLIC_INTAKE_COOKIE_MAX_AGE_SEC) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSec,
  };
}

export function clearFirmIntakeCookieOptions() {
  return firmIntakeCookieOptions(0);
}