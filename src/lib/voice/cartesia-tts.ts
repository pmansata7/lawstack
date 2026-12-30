import "server-only";

import { getEffectivePlatformEnv } from "@/lib/ai/platform-config";
import {
  buildCartesiaTtsRequestBody,
  getCartesiaApiVersion,
} from "@/lib/voice/platform-voice-config";

export { buildCartesiaTtsRequestBody } from "@/lib/voice/platform-voice-config";

const CARTESIA_TTS_BYTES_URL = "https://api.cartesia.ai/tts/bytes";

export class CartesiaTtsNotConfiguredError extends Error {
  constructor() {
    super("Cartesia TTS requires CARTESIA_API_KEY in Super Admin or server environment.");
    this.name = "CartesiaTtsNotConfiguredError";
  }
}

async function cartesiaApiKey(): Promise<string> {
  const env = await getEffectivePlatformEnv();
  const apiKey = env.CARTESIA_API_KEY?.trim();
  if (!apiKey) {
    throw new CartesiaTtsNotConfiguredError();
  }
  return apiKey;
}

async function cartesiaTtsFetch(
  text: string,
): Promise<Response> {
  const env = await getEffectivePlatformEnv();
  const apiKey = await cartesiaApiKey();
  const response = await fetch(CARTESIA_TTS_BYTES_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-Key": apiKey,
      "Cartesia-Version": getCartesiaApiVersion(env),
    },
    body: JSON.stringify(buildCartesiaTtsRequestBody(text, env)),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(
      `Cartesia TTS failed (${response.status})${detail ? `: ${detail.slice(0, 240)}` : ""}`,
    );
  }

  return response;
}

export async function synthesizeCartesiaSpeechMp3(
  _organizationId: string,
  text: string,
): Promise<Buffer> {
  const response = await cartesiaTtsFetch(text);
  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

export async function synthesizeCartesiaSpeechMp3Stream(
  _organizationId: string,
  text: string,
): Promise<ReadableStream<Uint8Array>> {
  const response = await cartesiaTtsFetch(text);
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
  return body;
}