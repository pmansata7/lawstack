import { NextRequest, NextResponse } from "next/server";
import { getOrganizationForPublicFirmIntake } from "@/lib/client-intake/firm-intake-session";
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