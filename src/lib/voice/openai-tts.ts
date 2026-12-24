import "server-only";

import OpenAI from "openai";
import { isOrgOpenAiTtsConfigured } from "@/lib/client-intake/resolve-ai-provider";
import { prisma } from "@/lib/prisma";

async function resolveOrgOpenAiKey(organizationId: string): Promise<string | null> {
  const settings = await prisma.aiSetting.findUnique({
    where: { organizationId },
    select: { provider: true, apiKey: true },
  });
  if (settings?.provider === "openai" && settings.apiKey) {
    return settings.apiKey;
  }
  return null;
}

export class TextToSpeechNotConfiguredError extends Error {
  constructor() {
    super(
      "Spoken replies require an OpenAI API key in Settings → AI for this firm.",
    );
    this.name = "TextToSpeechNotConfiguredError";
  }
}

export async function synthesizeSpeechMp3(
  organizationId: string,
  text: string,
): Promise<Buffer> {
  if (!(await isOrgOpenAiTtsConfigured(organizationId))) {
    throw new TextToSpeechNotConfiguredError();
  }

  const apiKey = await resolveOrgOpenAiKey(organizationId);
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