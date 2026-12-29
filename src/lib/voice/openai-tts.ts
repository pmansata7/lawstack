import "server-only";

import OpenAI from "openai";
import { getEffectivePlatformEnv } from "@/lib/ai/platform-config";

export class TextToSpeechNotConfiguredError extends Error {
  constructor() {
    super(
      "Public intake TTS requires an OpenAI key configured in Super Admin (/admin) or OPENAI_API_KEY in the server environment.",
    );
    this.name = "TextToSpeechNotConfiguredError";
  }
}

function intakeTtsModel(): string {
  return process.env.INTAKE_TTS_MODEL?.trim() || "tts-1-hd";
}

function intakeTtsVoice(): "alloy" | "ash" | "coral" | "echo" | "fable" | "nova" | "onyx" | "sage" | "shimmer" {
  const v = process.env.INTAKE_TTS_VOICE?.trim() as
    | "alloy"
    | "ash"
    | "coral"
    | "echo"
    | "fable"
    | "nova"
    | "onyx"
    | "sage"
    | "shimmer"
    | undefined;
  return v ?? "nova";
}

export async function synthesizeSpeechMp3(
  _organizationId: string,
  text: string,
): Promise<Buffer> {
  const env = await getEffectivePlatformEnv();
  const apiKey = env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new TextToSpeechNotConfiguredError();
  }

  const client = new OpenAI({ apiKey });
  const response = await client.audio.speech.create({
    model: intakeTtsModel(),
    voice: intakeTtsVoice(),
    input: text.slice(0, 4096),
  });

  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

/** Stream MP3 bytes for progressive playback in the browser. */
export async function synthesizeSpeechMp3Stream(
  _organizationId: string,
  text: string,
): Promise<ReadableStream<Uint8Array>> {
  const env = await getEffectivePlatformEnv();
  const apiKey = env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new TextToSpeechNotConfiguredError();
  }

  const client = new OpenAI({ apiKey });
  const response = await client.audio.speech.create({
    model: intakeTtsModel(),
    voice: intakeTtsVoice(),
    input: text.slice(0, 4096),
  });

  const body = response.body;
  if (!body) {
    const buf = await synthesizeSpeechMp3(_organizationId, text);
    return new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(buf));
        controller.close();
      },
    });
  }
  return body as ReadableStream<Uint8Array>;
}