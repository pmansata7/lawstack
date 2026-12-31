import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  clearIntakeAccessCode,
  isIntakeAccessLocked,
  issueIntakeAccessCode,
} from "@/lib/client-intake/intake-access";
import { INTAKE_ACCESS_CODE_TTL_MS } from "@/lib/client-intake/intake-access-contract";
import { maskIntakeAccessEmail } from "@/lib/client-intake/intake-access-token";
import { sendIntakeAccessCodeEmail } from "@/lib/email/senders";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  clientIntakeLinkError,
  getClientIntakeLinkMetaByToken,
  isIntakeLinkUnavailable,
} from "@/lib/client-intake/validate-link";

const NO_STORE = { "Cache-Control": "no-store" };

function clientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown"
  );
}

/** Emails a fresh one-time code to the client's address on file. */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const ip = clientIp(req);
  const limit = checkRateLimit(`public-intake-access-code:${token}:${ip}`, 5, 10 * 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many code requests. Wait a few minutes before trying again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec ?? 600) } },
    );
  }

  const link = await getClientIntakeLinkMetaByToken(token);
  if (!link || isIntakeLinkUnavailable(clientIntakeLinkError(link))) {
    return NextResponse.json(
      { error: "This intake link is not available." },
      { status: 404, headers: NO_STORE },
    );
  }
  if (!isIntakeAccessLocked(link)) {
    return NextResponse.json(
      { error: "This intake is open. Reload the page to continue.", code: "ACCESS_NOT_LOCKED" },
      { status: 409, headers: NO_STORE },
    );
  }
  if (!link.clientEmail?.trim()) {
    return NextResponse.json(
      {
        error:
          "This intake has no email on file, so we can't email you a code. Contact your attorney for a new link.",
        code: "ACCESS_NO_EMAIL",
      },
      { status: 409, headers: NO_STORE },
    );
  }

  const issued = await issueIntakeAccessCode(link.id);
  if (!issued.ok) {
    return NextResponse.json(
      { error: issued.error },
      {
        status: issued.status,
        headers: {
          ...NO_STORE,
          ...(issued.status === 429 ? { "Retry-After": String(issued.retryAfterSec) } : {}),
        },
      },
    );
  }

  const org = await prisma.organization.findUnique({
    where: { id: link.organizationId },
    select: { name: true },
  });
  const recipient = link.clientEmail.trim();
  const sent = await sendIntakeAccessCodeEmail({
    to: recipient,
    firmName: org?.name ?? "Your law firm",
    code: issued.code,
    expiresMinutes: Math.round(INTAKE_ACCESS_CODE_TTL_MS / 60_000),
  });

  if (!sent.ok) {
    await clearIntakeAccessCode(link.id, issued.hash);
    // Local development without an email provider: surface the code so the flow can be tested.
    if (sent.skipped && process.env.NODE_ENV !== "production") {
      console.warn(`[intake-access] Email provider not configured; access code ${issued.code}`);
      return NextResponse.json(
        {
          ok: true,
          emailMasked: maskIntakeAccessEmail(recipient),
          resendAfterSec: 60,
          devCode: issued.code,
        },
        { headers: NO_STORE },
      );
    }
    return NextResponse.json(
      { error: "We couldn't email your code right now. Try again in a moment." },
      { status: 503, headers: NO_STORE },
    );
  }

  return NextResponse.json(
    { ok: true, emailMasked: maskIntakeAccessEmail(recipient), resendAfterSec: 60 },
    { headers: NO_STORE },
  );
}
