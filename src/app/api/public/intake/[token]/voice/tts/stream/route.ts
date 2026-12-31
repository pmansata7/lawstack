import { NextRequest, NextResponse } from "next/server";
import {
  getClientIntakeLinkMetaByToken,
  clientIntakeLinkError,
} from "@/lib/client-intake/validate-link";
import { checkRateLimit } from "@/lib/rate-limit";
import { intakeAccessDeniedResponse } from "@/lib/client-intake/intake-access";
import {
  synthesizeSpeechMp3Stream,
  TextToSpeechNotConfiguredError,
} from "@/lib/voice/intake-tts";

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
  const limit = checkRateLimit(`public-intake-tts:${token}:${ip}`, 40, 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }

  const [link, body] = await Promise.all([
    getClientIntakeLinkMetaByToken(token),
    req.json().catch(() => ({})),
  ]);
  const err = clientIntakeLinkError(link);
  if (err === "not_found" || err === "revoked" || err === "expired" || !link) {
    return NextResponse.json({ error: "Unavailable." }, { status: 404 });
  }
  const denied = intakeAccessDeniedResponse(req, link);
  if (denied) return denied;

  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!text || text.length > 4096) {
    return NextResponse.json({ error: "Invalid text." }, { status: 400 });
  }

  try {
    const stream = await synthesizeSpeechMp3Stream(link.organizationId, text);
    return new NextResponse(stream, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof TextToSpeechNotConfiguredError) {
      return NextResponse.json(
        { error: "Spoken replies are not available right now." },
        { status: 503 },
      );
    }
    console.error("Intake TTS stream error:", error);
    return NextResponse.json({ error: "Could not synthesize speech." }, { status: 500 });
  }
}