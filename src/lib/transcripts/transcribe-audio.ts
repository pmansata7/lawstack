import "server-only";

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
      "Audio transcription requires Cartesia (CARTESIA_API_KEY) on this platform deployment.",
    );
    this.name = "TranscriptionNotConfiguredError";
  }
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

  try {
    return await transcribeCartesiaAudioBuffer(buffer, fileName, mimeType);
  } catch (error) {
    if (error instanceof CartesiaSttNotConfiguredError) {
      throw new TranscriptionNotConfiguredError();
    }
    throw error;
  }
}