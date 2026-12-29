import type OpenAI from "openai";

const OPENAI_TTS_VOICES = new Set([
  "alloy",
  "ash",
  "ballad",
  "coral",
  "echo",
  "fable",
  "onyx",
  "nova",
  "sage",
  "shimmer",
  "verse",
  "marin",
  "cedar",
]);

export function getIntakeTtsModel(): string {
  const fromEnv = process.env.INTAKE_TTS_MODEL?.trim();
  return fromEnv && fromEnv.length > 0 ? fromEnv : "tts-1-hd";
}

export function getIntakeTtsVoice(): OpenAI.Audio.SpeechCreateParams["voice"] {
  const fromEnv = process.env.INTAKE_TTS_VOICE?.trim().toLowerCase();
  if (fromEnv && OPENAI_TTS_VOICES.has(fromEnv)) {
    return fromEnv;
  }
  return "nova";
}