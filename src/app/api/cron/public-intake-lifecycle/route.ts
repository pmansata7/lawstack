import { NextRequest, NextResponse } from "next/server";
import { runPublicIntakeLifecycle } from "@/lib/client-intake/public-lifecycle-service";
import { getEmailSiteUrl } from "@/lib/email/config";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Daily Vercel Cron endpoint for unfinished public firm portal intakes:
 * 1. Sends a 7-day warning email before expiration ("intake link and details will be deleted").
 * 2. Deletes unfinished public intake links and details once their 30-day window has expired.
 *
 * Vercel Cron: GET with `Authorization: Bearer $CRON_SECRET` (or `x-vercel-cron: 1`).
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  const auth = request.headers.get("authorization");

  if (secret) {
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  } else if (process.env.NODE_ENV === "production") {
    if (request.headers.get("x-vercel-cron") !== "1") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  try {
    const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
    const siteUrl = configuredSiteUrl || request.nextUrl.origin || getEmailSiteUrl();
    const result = await runPublicIntakeLifecycle({ siteUrl });
    return NextResponse.json({ ok: true, ...result }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[cron/public-intake-lifecycle] Failed:", error);
    return NextResponse.json(
      { error: "Public intake lifecycle run failed" },
      { status: 500 },
    );
  }
}
