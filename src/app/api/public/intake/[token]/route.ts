import { NextRequest, NextResponse } from "next/server";
import {
  getClientIntakeLinkByToken,
  clientIntakeLinkError,
} from "@/lib/client-intake/validate-link";
import {
  getPublicIntakeMeta,
  runClientIntakeTurn,
} from "@/lib/client-intake/service";
import { checkRateLimit } from "@/lib/rate-limit";
import { logAnalyticsEvent } from "@/lib/analytics/log-event";
import { AiNotConfiguredError } from "@/lib/ai/org-provider";

function clientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown"
  );
}

function rateLimitedResponse(retryAfterSec: number) {
  return NextResponse.json(
    { error: "Too many requests. Please wait a moment and try again." },
    {
      status: 429,
      headers: { "Retry-After": String(retryAfterSec) },
    },
  );
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const link = await getClientIntakeLinkByToken(token);
  const err = clientIntakeLinkError(link);
  if (err === "not_found" || err === "revoked" || err === "expired") {
    return NextResponse.json({ error: "This intake link is not available." }, { status: 404 });
  }
  if (!link) {
    return NextResponse.json({ error: "This intake link is not available." }, { status: 404 });
  }

  const meta = await getPublicIntakeMeta(link);
  return NextResponse.json({ meta });
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const ip = clientIp(req);
  const limit = checkRateLimit(`public-intake:${token}:${ip}`, 24, 60_000);
  if (!limit.allowed) {
    return rateLimitedResponse(limit.retryAfterSec ?? 60);
  }

  const link = await getClientIntakeLinkByToken(token);
  const err = clientIntakeLinkError(link);
  if (err === "not_found" || err === "revoked" || err === "expired") {
    return NextResponse.json({ error: "This intake link is not available." }, { status: 404 });
  }
  if (!link) {
    return NextResponse.json({ error: "This intake link is not available." }, { status: 404 });
  }
  if (err === "completed") {
    const meta = await getPublicIntakeMeta(link);
    return NextResponse.json({ complete: true, meta });
  }

  const body = await req.json().catch(() => ({}));
  const narrative =
    typeof body.narrative === "string" ? body.narrative.trim() : undefined;
  const answer =
    body.answer &&
    typeof body.answer === "object" &&
    typeof body.answer.questionId === "string" &&
    typeof body.answer.answer === "string"
      ? {
          questionId: body.answer.questionId,
          answer: body.answer.answer.trim(),
        }
      : undefined;

  if (!narrative && !answer) {
    return NextResponse.json(
      { error: "Send a narrative or an answer to continue." },
      { status: 400 },
    );
  }

  if (narrative && narrative.length < 20 && !answer) {
    return NextResponse.json(
      { error: "Please share a bit more detail (at least 20 characters)." },
      { status: 400 },
    );
  }

  try {
    const wasPending = link.status === "PENDING";
    const result = await runClientIntakeTurn(link, { narrative, answer });

    if (wasPending) {
      await logAnalyticsEvent(
        link.organizationId,
        link.createdByUserId,
        "intake.client_submission_started",
        { linkId: link.id, caseId: link.caseId },
      );
    }
    if (result.complete) {
      await logAnalyticsEvent(
        link.organizationId,
        link.createdByUserId,
        "intake.client_submission_completed",
        { linkId: link.id, caseId: link.caseId },
      );
      await logAnalyticsEvent(
        link.organizationId,
        link.createdByUserId,
        "intake.session_completed",
        { caseId: link.caseId, clientLinkId: link.id, source: "client" },
      );
    }

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof AiNotConfiguredError) {
      return NextResponse.json(
        { error: "Intake is temporarily unavailable. Your firm will follow up directly." },
        { status: 503 },
      );
    }
    if (error instanceof Error && error.message.includes("describing")) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Public client intake error:", error);
    return NextResponse.json({ error: "Something went wrong. Try again." }, { status: 500 });
  }
}