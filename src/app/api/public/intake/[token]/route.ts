import { NextRequest, NextResponse } from "next/server";
import {
  getClientIntakeLinkByToken,
  clientIntakeLinkError,
} from "@/lib/client-intake/validate-link";
import {
  getPublicIntakeMeta,
} from "@/lib/client-intake/service";
import {
  executePublicIntakeTurn,
  getCompletedPublicIntakeResponse,
} from "@/lib/client-intake/public-turn";
import { buildPublicIntakeTurnResponse } from "@/lib/client-intake/public-turn-response";
import type { IntakeVoiceSttPath } from "@/lib/client-intake/intake-analytics";
import { checkRateLimit } from "@/lib/rate-limit";

export const maxDuration = 60;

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
    return NextResponse.json(await getCompletedPublicIntakeResponse(link));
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

  const voiceSttPath =
    body.voiceSttPath === "browser" || body.voiceSttPath === "whisper"
      ? (body.voiceSttPath as IntakeVoiceSttPath)
      : undefined;

  const result = await executePublicIntakeTurn(link, { narrative, answer, voiceSttPath });
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json(buildPublicIntakeTurnResponse(result));
}