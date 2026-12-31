import "server-only";

import { getEffectivePlatformEnv } from "@/lib/ai/platform-config";
import {
  resolveIntakeTtsProvider,
  type IntakeTtsBackend,
} from "@/lib/voice/platform-voice-config";
import {
  CartesiaTtsNotConfiguredError,
  synthesizeCartesiaSpeechMp3,
  synthesizeCartesiaSpeechMp3Stream,
} from "@/lib/voice/cartesia-tts";

export {
  resolveIntakeTtsProvider,
  type IntakeTtsBackend,
} from "@/lib/voice/platform-voice-config";

export class TextToSpeechNotConfiguredError extends Error {
  constructor() {
    super(
      "Public intake TTS requires Cartesia (CARTESIA_API_KEY) in Super Admin (/admin) or server environment.",
    );
    this.name = "TextToSpeechNotConfiguredError";
  }
}

async function activeTtsBackend(): Promise<IntakeTtsBackend> {
  const env = await getEffectivePlatformEnv();
  const provider = resolveIntakeTtsProvider(env);
  if (!provider) {
    throw new TextToSpeechNotConfiguredError();
  }
  return provider;
}

export async function synthesizeSpeechMp3(
  organizationId: string,
  text: string,
): Promise<Buffer> {
  await activeTtsBackend();
  try {
    return await synthesizeCartesiaSpeechMp3(organizationId, text);
  } catch (error) {
    if (error instanceof CartesiaTtsNotConfiguredError) {
      throw new TextToSpeechNotConfiguredError();
    }
    throw error;
  }
}

export async function synthesizeSpeechMp3Stream(
  organizationId: string,
  text: string,
): Promise<ReadableStream<Uint8Array>> {
  await activeTtsBackend();
  try {
    return await synthesizeCartesiaSpeechMp3Stream(organizationId, text);
  } catch (error) {
    if (error instanceof CartesiaTtsNotConfiguredError) {
      throw new TextToSpeechNotConfiguredError();
    }
    throw error;
  }
}

/** @deprecated Use synthesizeSpeechMp3Stream */
export const synthesizeSpeechMp3ReadableStream = synthesizeSpeechMp3Stream;