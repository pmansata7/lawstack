import { NextRequest, NextResponse } from "next/server";
import {
  getClientIntakeLinkMetaByToken,
  clientIntakeLinkError,
} from "@/lib/client-intake/validate-link";
import { checkRateLimit } from "@/lib/rate-limit";
import { intakeAccessDeniedResponse } from "@/lib/client-intake/intake-access";
import {
  transcribeAudioBuffer,
  TranscriptionNotConfiguredError,
} from "@/lib/transcripts/transcribe-audio";

export const maxDuration = 60;

function clientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown"
  );
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const ip = clientIp(req);
  const limit = checkRateLimit(`public-intake-transcribe:${token}:${ip}`, 30, 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }

  const [link, form] = await Promise.all([
    getClientIntakeLinkMetaByToken(token),
    req.formData().catch(() => null),
  ]);
  const err = clientIntakeLinkError(link);
  if (err === "not_found" || err === "revoked" || err === "expired" || !link) {
    return NextResponse.json({ error: "Unavailable." }, { status: 404 });
  }
  const denied = intakeAccessDeniedResponse(req, link);
  if (denied) return denied;

  const file = form?.get("audio");
  if (!file || !(file instanceof Blob) || file.size === 0) {
    return NextResponse.json({ error: "Missing audio recording." }, { status: 400 });
  }
  if (file.size > 12 * 1024 * 1024) {
    return NextResponse.json({ error: "Recording is too large." }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const name =
    file instanceof File && file.name ? file.name : "intake-utterance.webm";

  try {
    const result = await transcribeAudioBuffer(
      link.organizationId,
      buffer,
      name,
      file.type || "audio/webm",
    );
    const text = result.content.trim();
    if (!text) {
      return NextResponse.json({ error: "Could not make out any speech." }, { status: 422 });
    }
    return NextResponse.json({ text });
  } catch (error) {
    if (error instanceof TranscriptionNotConfiguredError) {
      return NextResponse.json(
        { error: "Voice transcription is not available right now." },
        { status: 503 },
      );
    }
    console.error("Intake transcribe error:", error);
    return NextResponse.json({ error: "Could not transcribe audio." }, { status: 500 });
  }
}