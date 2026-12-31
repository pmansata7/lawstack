import { NextRequest, NextResponse } from "next/server";
import {
  canLockIntakeAccess,
  isIntakeAccessLocked,
  startIntakeAccess,
} from "@/lib/client-intake/intake-access";
import { INTAKE_ACCESS_TICKET_HEADER } from "@/lib/client-intake/intake-access-contract";
import {
  issueIntakeAccessToken,
  maskIntakeAccessEmail,
} from "@/lib/client-intake/intake-access-token";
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

function unavailable() {
  return NextResponse.json(
    { error: "This intake link is not available." },
    { status: 404, headers: NO_STORE },
  );
}

/**
 * Called when the intake page opens in a browser. The first open of an intake that
 * has an email on file starts it and returns a tab-scoped ticket. Once started, the
 * intake is locked: this endpoint only reports that, and a ticket is issued by the
 * verify endpoint after the client enters the emailed one-time code.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const limit = checkRateLimit(`public-intake-access:${token}:${clientIp(req)}`, 30, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many requests." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec ?? 60) } },
    );
  }

  const link = await getClientIntakeLinkMetaByToken(token);
  if (!link || isIntakeLinkUnavailable(clientIntakeLinkError(link))) return unavailable();

  if (isIntakeAccessLocked(link)) {
    return NextResponse.json(
      { locked: true, emailMasked: maskIntakeAccessEmail(link.clientEmail) },
      { headers: NO_STORE },
    );
  }

  const accessKey = canLockIntakeAccess(link) ? await startIntakeAccess(link) : null;
  const accessToken = accessKey
    ? issueIntakeAccessToken({ id: link.id, accessKey })
    : null;
  return NextResponse.json(
    { locked: Boolean(accessToken), accessToken },
    {
      headers: {
        ...NO_STORE,
        ...(accessToken ? { [INTAKE_ACCESS_TICKET_HEADER]: accessToken } : {}),
      },
    },
  );
}
