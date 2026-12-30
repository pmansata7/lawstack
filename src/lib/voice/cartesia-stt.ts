import "server-only";

import { getEffectivePlatformEnv } from "@/lib/ai/platform-config";
import type { TranscriptSegment } from "@/lib/transcripts/format-segments";
import {
  getCartesiaApiVersion,
  getCartesiaSttModel,
} from "@/lib/voice/platform-voice-config";

const CARTESIA_STT_URL = "https://api.cartesia.ai/stt";

export class CartesiaSttNotConfiguredError extends Error {
  constructor() {
    super("Cartesia STT requires CARTESIA_API_KEY in Super Admin or server environment.");
    this.name = "CartesiaSttNotConfiguredError";
  }
}

type CartesiaSttWord = {
  word?: string;
  start?: number;
  end?: number;
};

type CartesiaSttResponse = {
  text?: string;
  words?: CartesiaSttWord[];
};

function wordsToSegments(
  words: CartesiaSttWord[] | undefined,
  fallbackText: string,
): TranscriptSegment[] {
  if (!words?.length) {
    return [
      {
        speaker: null,
        text: fallbackText,
        startMs: 0,
        endMs: 0,
      },
    ];
  }
  return words
    .map((w) => ({
      speaker: null,
      text: (w.word ?? "").trim(),
      startMs: Math.round((w.start ?? 0) * 1000),
      endMs: Math.round((w.end ?? 0) * 1000),
    }))
    .filter((s) => s.text.length > 0);
}

export async function transcribeCartesiaAudioBuffer(
  buffer: Buffer,
  fileName: string,
  mimeType?: string | null,
): Promise<{ content: string; segments: TranscriptSegment[] }> {
  const env = await getEffectivePlatformEnv();
  const apiKey = env.CARTESIA_API_KEY?.trim();
  if (!apiKey) {
    throw new CartesiaSttNotConfiguredError();
  }

  const form = new FormData();
  const blob = new Blob([new Uint8Array(buffer)], {
    type: mimeType || "audio/webm",
  });
  form.append("file", blob, fileName || "recording.webm");
  form.append("model", getCartesiaSttModel(env));
  form.append("language", "en");
  form.append("timestamp_granularities[]", "word");

  const response = await fetch(CARTESIA_STT_URL, {
    method: "POST",
    headers: {
      "X-API-Key": apiKey,
      "Cartesia-Version": getCartesiaApiVersion(env),
    },
    body: form,
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(
      `Cartesia STT failed (${response.status})${detail ? `: ${detail.slice(0, 240)}` : ""}`,
    );
  }

  const json = (await response.json()) as CartesiaSttResponse;
  const content = json.text?.trim() ?? "";
  return {
    content,
    segments: wordsToSegments(json.words, content),
  };
}