import { NextRequest, NextResponse } from "next/server";
import {
  getClientIntakeLinkByToken,
  clientIntakeLinkError,
} from "@/lib/client-intake/validate-link";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  transcribeAudioBuffer,
  TranscriptionNotConfiguredError,
} from "@/lib/transcripts/transcribe-audio";

export const maxDuration = 120;

const MAX_AUDIO_BYTES = 10 * 1024 * 1024;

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
  const limit = checkRateLimit(`public-intake-transcribe:${token}:${ip}`, 40, 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }

  const link = await getClientIntakeLinkByToken(token);
  const err = clientIntakeLinkError(link);
  if (err === "not_found" || err === "revoked" || err === "expired" || !link) {
    return NextResponse.json({ error: "Unavailable." }, { status: 404 });
  }

  const formData = await req.formData().catch(() => null);
  const file = formData?.get("file");
  if (!file || typeof file === "string") {
    return NextResponse.json({ error: "A valid audio file is required." }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.byteLength === 0) {
    return NextResponse.json({ error: "Empty recording." }, { status: 400 });
  }
  if (buffer.byteLength > MAX_AUDIO_BYTES) {
    return NextResponse.json({ error: "Recording is too large." }, { status: 400 });
  }

  const fileName =
    typeof file.name === "string" && file.name.trim() ? file.name.trim() : "recording.webm";
  const mimeType = typeof file.type === "string" && file.type.trim() ? file.type : "audio/webm";

  try {
    const transcribed = await transcribeAudioBuffer(
      link.organizationId,
      buffer,
      fileName,
      mimeType,
    );
    const text = transcribed.content.trim();
    if (!text) {
      return NextResponse.json({ error: "Could not detect speech." }, { status: 422 });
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