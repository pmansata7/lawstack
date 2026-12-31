import { NextRequest, NextResponse } from "next/server";
import {
  FIRM_INTAKE_COOKIE,
  FirmIntakeRateLimitError,
  firmIntakeCookieOptions,
  getOrganizationForPublicFirmIntake,
  resolveFirmIntakeTokenForOrg,
} from "@/lib/client-intake/firm-intake-session";
import { getClientIntakeLinkByToken } from "@/lib/client-intake/validate-link";
import { getPublicIntakeMeta } from "@/lib/client-intake/service";
import { checkRateLimit } from "@/lib/rate-limit";

function clientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown"
  );
}

/** Public metadata only — does not create intake sessions or reveal other orgs. */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const ip = clientIp(req);
  const limit = checkRateLimit(`firm-intake-meta:${slug.toLowerCase()}:${ip}`, 60, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many requests." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec ?? 60) } },
    );
  }

  const org = await getOrganizationForPublicFirmIntake(slug);
  if (!org) {
    return NextResponse.json({ error: "Intake is not available." }, { status: 404 });
  }

  return NextResponse.json({
    firmName: org.name,
    slug: org.intakeSlug,
  });
}

/** Starts or resumes a browser's firm intake session and persists its httpOnly cookie. */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const org = await getOrganizationForPublicFirmIntake(slug);
  if (!org) {
    return NextResponse.json({ error: "Intake is not available." }, { status: 404 });
  }

  const body = await req.json().catch(() => ({}));
  const startNew = Boolean(body && typeof body === "object" && body.startNew === true);
  const existingToken = req.cookies.get(FIRM_INTAKE_COOKIE)?.value?.trim() || null;

  let token: string;
  try {
    token = await resolveFirmIntakeTokenForOrg(org, {
      clientIp: clientIp(req),
      existingToken,
      forceNew: startNew,
    });
  } catch (error) {
    if (error instanceof FirmIntakeRateLimitError || (error instanceof Error && error.message === "rate_limited")) {
      const retryAfterSec = error instanceof FirmIntakeRateLimitError ? error.retryAfterSec : 60;
      return NextResponse.json(
        { error: "rate_limited" },
        { status: 429, headers: { "Retry-After": String(retryAfterSec) } },
      );
    }
    throw error;
  }

  const link = await getClientIntakeLinkByToken(token);
  const meta = link ? await getPublicIntakeMeta(link) : null;

  const response = NextResponse.json(
    { token, ...(meta ? { meta } : {}) },
    { headers: { "Cache-Control": "no-store" } },
  );
  if (existingToken !== token) {
    response.cookies.set(FIRM_INTAKE_COOKIE, token, firmIntakeCookieOptions());
  }
  return response;
}