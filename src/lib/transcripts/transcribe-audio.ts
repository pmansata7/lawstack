import "server-only";

import OpenAI from "openai";
import { getEffectivePlatformEnv } from "@/lib/ai/platform-config";
import type { TranscriptSegment } from "@/lib/transcripts/format-segments";
import {
  CartesiaSttNotConfiguredError,
  transcribeCartesiaAudioBuffer,
} from "@/lib/voice/cartesia-stt";
import { resolveIntakeSttProvider } from "@/lib/voice/platform-voice-config";

export class TranscriptionNotConfiguredError extends Error {
  constructor() {
    super(
      "Audio transcription requires Cartesia (CARTESIA_API_KEY) or OpenAI (OPENAI_API_KEY) on this platform deployment.",
    );
    this.name = "TranscriptionNotConfiguredError";
  }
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

async function transcribeOpenAiAudioBuffer(
  buffer: Buffer,
  fileName: string,
  mimeType?: string | null,
): Promise<{ content: string; segments: TranscriptSegment[] }> {
  const env = await getEffectivePlatformEnv();
  const apiKey = env.OPENAI_API_KEY?.trim();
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

export async function transcribeAudioBuffer(
  _organizationId: string,
  buffer: Buffer,
  fileName: string,
  mimeType?: string | null,
): Promise<{ content: string; segments: TranscriptSegment[] }> {
  const env = await getEffectivePlatformEnv();
  const provider = resolveIntakeSttProvider(env);
  if (!provider) {
    throw new TranscriptionNotConfiguredError();
  }

  if (provider === "cartesia") {
    try {
      return await transcribeCartesiaAudioBuffer(buffer, fileName, mimeType);
    } catch (error) {
      if (error instanceof CartesiaSttNotConfiguredError) {
        throw new TranscriptionNotConfiguredError();
      }
      throw error;
    }
  }

  return transcribeOpenAiAudioBuffer(buffer, fileName, mimeType);
}