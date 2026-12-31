import { NextRequest, NextResponse } from "next/server";
import {
  getOrCreateIntakeAccessKey,
  isIntakeAccessLocked,
  verifyIntakeAccessCode,
} from "@/lib/client-intake/intake-access";
import { INTAKE_ACCESS_TICKET_HEADER } from "@/lib/client-intake/intake-access-contract";
import { issueIntakeAccessToken } from "@/lib/client-intake/intake-access-token";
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

/** Exchanges the emailed one-time code for a tab-scoped access ticket. */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const limit = checkRateLimit(
    `public-intake-access-verify:${token}:${clientIp(req)}`,
    15,
    10 * 60_000,
  );
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many attempts. Wait a few minutes before trying again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec ?? 600) } },
    );
  }

  const [link, body] = await Promise.all([
    getClientIntakeLinkMetaByToken(token),
    req.json().catch(() => ({})),
  ]);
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

  const accessKey = link.accessKey ?? (await getOrCreateIntakeAccessKey(link.id));
  if (!accessKey) {
    return NextResponse.json(
      { error: "This intake link is not available." },
      { status: 404, headers: NO_STORE },
    );
  }

  const result = await verifyIntakeAccessCode(link.id, accessKey, body?.code);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status, headers: NO_STORE });
  }

  const accessToken = issueIntakeAccessToken({ id: link.id, accessKey: result.accessKey });
  return NextResponse.json(
    { ok: true, accessToken },
    {
      headers: {
        ...NO_STORE,
        ...(accessToken ? { [INTAKE_ACCESS_TICKET_HEADER]: accessToken } : {}),
      },
    },
  );
}
