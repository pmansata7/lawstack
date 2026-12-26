import "server-only";

import OpenAI from "openai";
import { getEffectivePlatformAiConfig } from "@/lib/ai/platform-config";

export class TextToSpeechNotConfiguredError extends Error {
  constructor() {
    super(
      "Public intake TTS requires an OpenAI API key configured in Super Admin (/admin) or OPENAI_API_KEY in the server environment.",
    );
    this.name = "TextToSpeechNotConfiguredError";
  }
}

export async function synthesizeSpeechMp3(
  _organizationId: string,
  text: string,
): Promise<Buffer> {
  const config = await getEffectivePlatformAiConfig();
  const apiKey = config.openaiApiKey;
  if (!apiKey) {
    throw new TextToSpeechNotConfiguredError();
  }

  const client = new OpenAI({ apiKey });
  const response = await client.audio.speech.create({
    model: "tts-1",
    voice: "nova",
    input: text.slice(0, 4096),
  });

  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}