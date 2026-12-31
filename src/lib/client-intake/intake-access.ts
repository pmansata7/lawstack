import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  INTAKE_ACCESS_CODE_RESEND_COOLDOWN_MS,
  INTAKE_ACCESS_CODE_TTL_MS,
  INTAKE_ACCESS_HEADER,
  INTAKE_ACCESS_MAX_ATTEMPTS,
  INTAKE_ACCESS_REQUIRED,
  INTAKE_ACCESS_REQUIRED_MESSAGE,
  INTAKE_ACCESS_TICKET_HEADER,
} from "@/lib/client-intake/intake-access-contract";
import {
  generateIntakeAccessCode,
  generateIntakeAccessKey,
  hashIntakeAccessCode,
  intakeAccessCodesMatch,
  isIntakeAccessLocked,
  issueIntakeAccessToken,
  normalizeIntakeAccessCode,
  verifyIntakeAccessToken,
} from "@/lib/client-intake/intake-access-token";

export { isIntakeAccessLocked };

export type IntakeAccessLink = {
  id: string;
  accessStartedAt: Date | null;
  accessKey: string | null;
};

/** Without an email on file there is nowhere to send the code, so the link must never be locked. */
export function canLockIntakeAccess(link: { clientEmail?: string | null }): boolean {
  return Boolean(link.clientEmail?.trim());
}

export async function getOrCreateIntakeAccessKey(linkId: string): Promise<string | null> {
  const fresh = generateIntakeAccessKey();
  const claimed = await prisma.clientIntakeLink.updateMany({
    where: { id: linkId, accessKey: null },
    data: { accessKey: fresh },
  });
  if (claimed.count === 1) return fresh;
  const row = await prisma.clientIntakeLink.findUnique({
    where: { id: linkId },
    select: { accessKey: true },
  });
  return row?.accessKey ?? null;
}

/**
 * Marks the intake as started so later opens require the emailed code. Links without
 * a client email stay open, because they have nowhere to send a code. Returns the
 * link's signing key, or null when the link is gone or cannot be locked.
 */
export async function startIntakeAccess(link: {
  id: string;
  clientEmail?: string | null;
}): Promise<string | null> {
  if (!canLockIntakeAccess(link)) return null;
  await prisma.clientIntakeLink.updateMany({
    where: { id: link.id, accessStartedAt: null },
    data: { accessStartedAt: new Date() },
  });
  return getOrCreateIntakeAccessKey(link.id);
}

/** Issues a ticket for a link that has just been started; null when it cannot be locked. */
export async function issueIntakeAccessTicket(link: {
  id: string;
  clientEmail?: string | null;
}): Promise<string | null> {
  const accessKey = await startIntakeAccess(link);
  if (!accessKey) return null;
  return issueIntakeAccessToken({ id: link.id, accessKey });
}

/** Returns a 401 response when the intake is locked and the request carries no valid ticket. */
export function intakeAccessDeniedResponse(
  req: NextRequest | Request,
  link: IntakeAccessLink,
): NextResponse | null {
  if (!isIntakeAccessLocked(link)) return null;
  if (verifyIntakeAccessToken(link, req.headers.get(INTAKE_ACCESS_HEADER))) return null;
  return NextResponse.json(
    { error: INTAKE_ACCESS_REQUIRED_MESSAGE, code: INTAKE_ACCESS_REQUIRED },
    { status: 401, headers: { "Cache-Control": "no-store" } },
  );
}

export function withIntakeAccessTicket<T extends Response>(
  response: T,
  ticket: string | null,
): T {
  if (ticket) response.headers.set(INTAKE_ACCESS_TICKET_HEADER, ticket);
  return response;
}

export async function issueIntakeAccessCode(linkId: string, now = new Date()) {
  const accessKey = await getOrCreateIntakeAccessKey(linkId);
  if (!accessKey) {
    return { ok: false as const, status: 404, error: "This intake link is not available." };
  }

  const code = generateIntakeAccessCode();
  const hash = hashIntakeAccessCode(accessKey, code);
  const stored = await prisma.clientIntakeLink.updateMany({
    where: {
      id: linkId,
      accessKey,
      OR: [
        { accessCodeSentAt: null },
        { accessCodeSentAt: { lt: new Date(now.getTime() - INTAKE_ACCESS_CODE_RESEND_COOLDOWN_MS) } },
      ],
    },
    data: {
      accessCodeHash: hash,
      accessCodeExpiresAt: new Date(now.getTime() + INTAKE_ACCESS_CODE_TTL_MS),
      accessCodeSentAt: now,
      accessCodeAttempts: 0,
    },
  });

  if (stored.count === 0) {
    return {
      ok: false as const,
      status: 429,
      retryAfterSec: Math.ceil(INTAKE_ACCESS_CODE_RESEND_COOLDOWN_MS / 1000),
      error: "A code was emailed to you moments ago. Wait a minute before requesting another.",
    };
  }
  return { ok: true as const, code, hash };
}

/** Lets the client request a fresh code right away when the email could not be sent. */
export async function clearIntakeAccessCode(linkId: string, hash: string) {
  await prisma.clientIntakeLink.updateMany({
    where: { id: linkId, accessCodeHash: hash },
    data: { accessCodeHash: null, accessCodeExpiresAt: null, accessCodeSentAt: null },
  });
}

export async function verifyIntakeAccessCode(
  linkId: string,
  accessKey: string,
  rawCode: unknown,
  now = new Date(),
) {
  const code = normalizeIntakeAccessCode(rawCode);
  if (!code) {
    return { ok: false as const, status: 400, error: "Enter the 6-digit code." };
  }

  const row = await prisma.clientIntakeLink.findUnique({
    where: { id: linkId },
    select: {
      accessCodeHash: true,
      accessCodeExpiresAt: true,
      accessCodeAttempts: true,
    },
  });

  if (!row?.accessCodeHash) {
    return {
      ok: false as const,
      status: 400,
      error: "That code isn't valid. Request a new code and try again.",
    };
  }
  if (!row.accessCodeExpiresAt || row.accessCodeExpiresAt.getTime() <= now.getTime()) {
    return {
      ok: false as const,
      status: 400,
      error: "That code has expired. Request a new code and try again.",
    };
  }
  if (row.accessCodeAttempts >= INTAKE_ACCESS_MAX_ATTEMPTS) {
    return {
      ok: false as const,
      status: 429,
      error: "Too many incorrect attempts. Request a new code and try again.",
    };
  }

  const candidate = hashIntakeAccessCode(accessKey, code);
  if (!intakeAccessCodesMatch(row.accessCodeHash, candidate)) {
    await prisma.clientIntakeLink.updateMany({
      where: {
        id: linkId,
        accessCodeHash: row.accessCodeHash,
        accessCodeAttempts: { lt: INTAKE_ACCESS_MAX_ATTEMPTS },
      },
      data: { accessCodeAttempts: { increment: 1 } },
    });
    return {
      ok: false as const,
      status: 400,
      error: "That code isn't valid. Check it and try again.",
    };
  }

  // Single use: consume the code only if it is still the one that was just verified.
  const consumed = await prisma.clientIntakeLink.updateMany({
    where: { id: linkId, accessCodeHash: row.accessCodeHash },
    data: {
      accessCodeHash: null,
      accessCodeExpiresAt: null,
      accessCodeAttempts: 0,
      lastAccessedAt: now,
    },
  });
  if (consumed.count === 0) {
    return {
      ok: false as const,
      status: 400,
      error: "That code has already been used. Request a new code and try again.",
    };
  }

  return { ok: true as const, accessKey };
}
