import "server-only";

import OpenAI from "openai";
import { prisma } from "@/lib/prisma";

async function resolveOpenAiKey(organizationId: string): Promise<string | null> {
  const settings = await prisma.aiSetting.findUnique({
    where: { organizationId },
  });
  if (settings?.provider === "openai" && settings.apiKey) {
    return settings.apiKey;
  }
  return process.env.OPENAI_API_KEY ?? null;
}

export class TextToSpeechNotConfiguredError extends Error {
  constructor() {
    super(
      "Spoken replies require an OpenAI API key in Settings → AI, or OPENAI_API_KEY on the server.",
    );
    this.name = "TextToSpeechNotConfiguredError";
  }
}

export async function synthesizeSpeechMp3(
  organizationId: string,
  text: string,
): Promise<Buffer> {
  const apiKey = await resolveOpenAiKey(organizationId);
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