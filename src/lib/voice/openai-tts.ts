import "server-only";

import OpenAI from "openai";
import { Readable } from "node:stream";
import { getEffectivePlatformEnv } from "@/lib/ai/platform-config";
import { getIntakeTtsModel, getIntakeTtsVoice } from "@/lib/voice/intake-tts-config";

export { getIntakeTtsModel, getIntakeTtsVoice } from "@/lib/voice/intake-tts-config";

export class TextToSpeechNotConfiguredError extends Error {
  constructor() {
    super(
      "Public intake TTS requires an OpenAI key configured in Super Admin (/admin) or OPENAI_API_KEY in the server environment.",
    );
    this.name = "TextToSpeechNotConfiguredError";
  }
}

let cachedTtsClient: { apiKey: string; client: OpenAI } | null = null;

function getOpenAiTtsClient(apiKey: string): OpenAI {
  if (cachedTtsClient && cachedTtsClient.apiKey === apiKey) {
    return cachedTtsClient.client;
  }
  const client = new OpenAI({ apiKey });
  cachedTtsClient = { apiKey, client };
  return client;
}

async function createOpenAiTtsClient(): Promise<OpenAI> {
  const env = await getEffectivePlatformEnv();
  const apiKey = env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new TextToSpeechNotConfiguredError();
  }
  return getOpenAiTtsClient(apiKey);
}

function speechInput(text: string): string {
  return text.slice(0, 4096);
}

function baseSpeechParams(text: string): OpenAI.Audio.SpeechCreateParams {
  return {
    model: getIntakeTtsModel(),
    voice: getIntakeTtsVoice(),
    input: speechInput(text),
    response_format: "mp3",
  };
}

export async function synthesizeSpeechMp3(
  _organizationId: string,
  text: string,
): Promise<Buffer> {
  const client = await createOpenAiTtsClient();
  const response = await client.audio.speech.create(baseSpeechParams(text));
  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

/** Stream MP3 bytes for progressive playback in the browser. */
export async function synthesizeSpeechMp3Stream(
  _organizationId: string,
  text: string,
): Promise<ReadableStream<Uint8Array>> {
  const client = await createOpenAiTtsClient();
  const response = await client.audio.speech.create(baseSpeechParams(text));
  const body = response.body;
  if (!body) {
    const arrayBuffer = await response.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    return new ReadableStream({
      start(controller) {
        controller.enqueue(bytes);
        controller.close();
      },
    });
  }
  if (typeof (body as ReadableStream<Uint8Array>).getReader === "function") {
    return body as ReadableStream<Uint8Array>;
  }
  return Readable.toWeb(body as unknown as Readable) as ReadableStream<Uint8Array>;
}

/** @deprecated Use synthesizeSpeechMp3Stream */
export const synthesizeSpeechMp3ReadableStream = synthesizeSpeechMp3Stream;