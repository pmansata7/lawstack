import "server-only";

import OpenAI from "openai";
import { getEffectivePlatformEnv } from "@/lib/ai/platform-config";
import type { TranscriptSegment } from "@/lib/transcripts/format-segments";

export class TranscriptionNotConfiguredError extends Error {
  constructor() {
    super(
      "Audio transcription is not configured on this platform deployment. Please contact your Lawstack administrator.",
    );
    this.name = "TranscriptionNotConfiguredError";
  }
}

async function resolvePlatformOpenAiKey(): Promise<string | null> {
  const env = await getEffectivePlatformEnv();
  const key = env.OPENAI_API_KEY?.trim();
  return key ? key : null;
}

function whisperSegmentsToTranscript(
  verbose: OpenAI.Audio.Transcriptions.TranscriptionVerbose,
): { content: string; segments: TranscriptSegment[] } {
  const segments: TranscriptSegment[] = (verbose.segments ?? []).map((s) => ({
    speaker: null,
    text: s.text.trim(),
    startMs: Math.round((s.start ?? 0) * 1000),
    endMs: Math.round((s.end ?? 0) * 1000),
  }));

  const content =
    verbose.text?.trim() ||
    segments.map((s) => s.text).join(" ").trim();

  return { content, segments };
}

export async function transcribeAudioBuffer(
  _organizationId: string,
  buffer: Buffer,
  fileName: string,
  mimeType?: string | null,
): Promise<{ content: string; segments: TranscriptSegment[] }> {
  const apiKey = await resolvePlatformOpenAiKey();
  if (!apiKey) {
    throw new TranscriptionNotConfiguredError();
  }

  const client = new OpenAI({ apiKey });
  const blob = new Blob([new Uint8Array(buffer)], {
    type: mimeType || "audio/webm",
  });
  const file = new File([blob], fileName || "recording.webm", {
    type: mimeType || "audio/webm",
  });

  const result = await client.audio.transcriptions.create({
    file,
    model: "whisper-1",
    response_format: "verbose_json",
  });

  return whisperSegmentsToTranscript(result);
}
