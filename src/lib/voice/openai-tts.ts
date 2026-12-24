import "server-only";

import OpenAI from "openai";
import { isPlatformOpenAiTtsConfigured } from "@/lib/client-intake/resolve-ai-provider";

export class TextToSpeechNotConfiguredError extends Error {
  constructor() {
    super(
      "Public intake TTS requires OPENAI_API_KEY on the Lawstack deployment.",
    );
    this.name = "TextToSpeechNotConfiguredError";
  }
}

export async function synthesizeSpeechMp3(
  _organizationId: string,
  text: string,
): Promise<Buffer> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey || !isPlatformOpenAiTtsConfigured()) {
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