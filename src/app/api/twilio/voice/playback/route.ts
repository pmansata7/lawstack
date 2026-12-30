import { NextRequest, NextResponse } from "next/server";
import { verifyTwilioVoicePlaybackQuery } from "@/lib/voice/twilio-playback-url";
import {
  synthesizeSpeechMp3,
  TextToSpeechNotConfiguredError,
} from "@/lib/voice/intake-tts";

export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const text = await verifyTwilioVoicePlaybackQuery(req.nextUrl.searchParams);
  if (!text) {
    return NextResponse.json({ error: "Invalid or expired playback link." }, { status: 403 });
  }

  try {
    const audio = await synthesizeSpeechMp3("", text);
    return new NextResponse(new Uint8Array(audio), {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch (error) {
    if (error instanceof TextToSpeechNotConfiguredError) {
      return NextResponse.json({ error: "TTS not configured." }, { status: 503 });
    }
    console.error("Twilio playback TTS error:", error);
    return NextResponse.json({ error: "Could not synthesize speech." }, { status: 500 });
  }
}