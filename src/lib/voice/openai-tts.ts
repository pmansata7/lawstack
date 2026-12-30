import "server-only";

import OpenAI from "openai";
import { Readable } from "node:stream";
import { getEffectivePlatformEnv } from "@/lib/ai/platform-config";
import {
  getIntakeTtsModel,
  getIntakeTtsVoice,
  speechTranscript,
} from "@/lib/voice/platform-voice-config";

export { getIntakeTtsModel, getIntakeTtsVoice } from "@/lib/voice/platform-voice-config";

export class OpenAiTtsNotConfiguredError extends Error {
  constructor() {
    super(
      "OpenAI TTS requires OPENAI_API_KEY in Super Admin (/admin) or server environment.",
    );
    this.name = "OpenAiTtsNotConfiguredError";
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
    throw new OpenAiTtsNotConfiguredError();
  }
  return getOpenAiTtsClient(apiKey);
}

function baseSpeechParams(text: string): OpenAI.Audio.SpeechCreateParams {
  return {
    model: getIntakeTtsModel(),
    voice: getIntakeTtsVoice(),
    input: speechTranscript(text),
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