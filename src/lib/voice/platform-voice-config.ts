import type OpenAI from "openai";

export type PlatformVoiceBackend = "cartesia" | "openai";

const OPENAI_TTS_MODELS = new Set([
  "tts-1",
  "tts-1-hd",
  "gpt-4o-mini-tts",
  "gpt-4o-mini-tts-2025-12-15",
]);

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

const CARTESIA_TTS_MODELS = new Set([
  "sonic-3.5",
  "sonic-3",
  "sonic-latest",
  "sonic-3.6",
]);

const CARTESIA_STT_MODELS = new Set(["ink-whisper"]);

const CARTESIA_API_VERSIONS = new Set(["2024-06-10", "2024-11-13"]);

/** Example voice from Cartesia docs; override with INTAKE_CARTESIA_VOICE_ID. */
export const DEFAULT_CARTESIA_VOICE_ID =
  "db6b0ed5-d5d3-463d-ae85-518a07d3c2b4";

export const VOICE_SETTING_AUTO_VALUE = "__auto__";
export const CUSTOM_CARTESIA_VOICE_VALUE = "__custom_voice__";

/** Allowed values for Super Admin voice settings selects. */
export const PLATFORM_VOICE_BACKEND_OPTIONS = [
  "cartesia",
  "openai",
] as const satisfies readonly PlatformVoiceBackend[];

export const CARTESIA_TTS_MODEL_OPTIONS = Array.from(CARTESIA_TTS_MODELS).sort();

export const CARTESIA_STT_MODEL_OPTIONS = Array.from(CARTESIA_STT_MODELS).sort();

export const CARTESIA_VOICE_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
}> = [
  {
    id: DEFAULT_CARTESIA_VOICE_ID,
    label: "Default English (Cartesia docs sample)",
  },
];

export function isCartesiaVoicePreset(voiceId: string): boolean {
  const trimmed = voiceId.trim();
  return CARTESIA_VOICE_PRESETS.some((preset) => preset.id === trimmed);
}

export function isCustomCartesiaVoiceId(voiceId: string): boolean {
  const trimmed = voiceId.trim();
  return Boolean(trimmed) && !isCartesiaVoicePreset(trimmed);
}

export function resolveCartesiaVoiceSelectValue(
  voiceId: string,
  customMode: boolean,
): string {
  if (customMode) {
    return CUSTOM_CARTESIA_VOICE_VALUE;
  }
  const trimmed = voiceId.trim();
  if (!trimmed) {
    return VOICE_SETTING_AUTO_VALUE;
  }
  if (isCartesiaVoicePreset(trimmed)) {
    return trimmed;
  }
  return CUSTOM_CARTESIA_VOICE_VALUE;
}

export function applyCartesiaVoiceSelectChange(
  nextSelectValue: string | null,
  currentVoiceId: string,
): { voiceId: string; customMode: boolean } {
  if (!nextSelectValue || nextSelectValue === VOICE_SETTING_AUTO_VALUE) {
    return { voiceId: "", customMode: false };
  }
  if (nextSelectValue === CUSTOM_CARTESIA_VOICE_VALUE) {
    const trimmed = currentVoiceId.trim();
    return {
      voiceId: isCustomCartesiaVoiceId(trimmed) ? currentVoiceId : "",
      customMode: true,
    };
  }
  return { voiceId: nextSelectValue, customMode: false };
}

export function speechTranscript(text: string): string {
  return text.slice(0, 4096);
}

export function hasCartesiaVoiceCredentials(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return Boolean(env.CARTESIA_API_KEY?.trim());
}

export function hasOpenAiVoiceCredentials(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return Boolean(env.OPENAI_API_KEY?.trim());
}

function explicitVoiceBackend(
  env: NodeJS.ProcessEnv,
  slot: "INTAKE_VOICE_PROVIDER" | "INTAKE_TTS_PROVIDER" | "INTAKE_STT_PROVIDER",
): PlatformVoiceBackend | null {
  const unified = env.INTAKE_VOICE_PROVIDER?.trim().toLowerCase();
  if (unified === "cartesia" || unified === "openai") {
    return unified;
  }
  const slotValue = env[slot]?.trim().toLowerCase();
  if (slotValue === "cartesia" || slotValue === "openai") {
    return slotValue;
  }
  return null;
}

function resolveVoiceBackendForSlot(
  env: NodeJS.ProcessEnv,
  slot: "INTAKE_TTS_PROVIDER" | "INTAKE_STT_PROVIDER",
): PlatformVoiceBackend | null {
  const explicit = explicitVoiceBackend(env, slot);
  if (explicit === "cartesia") {
    return hasCartesiaVoiceCredentials(env) ? "cartesia" : null;
  }
  if (explicit === "openai") {
    return hasOpenAiVoiceCredentials(env) ? "openai" : null;
  }
  if (hasCartesiaVoiceCredentials(env)) {
    return "cartesia";
  }
  if (hasOpenAiVoiceCredentials(env)) {
    return "openai";
  }
  return null;
}

/** TTS backend for browser Talk, Twilio `<Play>`, etc. */
export function resolveIntakeTtsProvider(
  env: NodeJS.ProcessEnv = process.env,
): PlatformVoiceBackend | null {
  return resolveVoiceBackendForSlot(env, "INTAKE_TTS_PROVIDER");
}

/** STT backend for uploaded audio (intake + case transcripts). */
export function resolveIntakeSttProvider(
  env: NodeJS.ProcessEnv = process.env,
): PlatformVoiceBackend | null {
  return resolveVoiceBackendForSlot(env, "INTAKE_STT_PROVIDER");
}

export function getCartesiaTtsModel(env: NodeJS.ProcessEnv = process.env): string {
  const fromEnv = env.INTAKE_CARTESIA_MODEL?.trim();
  if (fromEnv && CARTESIA_TTS_MODELS.has(fromEnv)) {
    return fromEnv;
  }
  return "sonic-3.5";
}

export function getCartesiaSttModel(env: NodeJS.ProcessEnv = process.env): string {
  const fromEnv = env.INTAKE_CARTESIA_STT_MODEL?.trim();
  if (fromEnv && CARTESIA_STT_MODELS.has(fromEnv)) {
    return fromEnv;
  }
  return "ink-whisper";
}

export function getCartesiaVoiceId(env: NodeJS.ProcessEnv = process.env): string {
  const fromEnv = env.INTAKE_CARTESIA_VOICE_ID?.trim();
  if (fromEnv) {
    return fromEnv;
  }
  return DEFAULT_CARTESIA_VOICE_ID;
}

export function getCartesiaApiVersion(
  env: NodeJS.ProcessEnv = process.env,
): string {
  const fromEnv = env.INTAKE_CARTESIA_API_VERSION?.trim();
  if (fromEnv && CARTESIA_API_VERSIONS.has(fromEnv)) {
    return fromEnv;
  }
  return "2024-11-13";
}

export function getIntakeTtsModel(): string {
  const fromEnv = process.env.INTAKE_TTS_MODEL?.trim();
  if (fromEnv && OPENAI_TTS_MODELS.has(fromEnv)) {
    return fromEnv;
  }
  return "tts-1-hd";
}

export function getIntakeTtsVoice(): OpenAI.Audio.SpeechCreateParams["voice"] {
  const fromEnv = process.env.INTAKE_TTS_VOICE?.trim().toLowerCase();
  if (fromEnv && OPENAI_TTS_VOICES.has(fromEnv)) {
    return fromEnv;
  }
  return "nova";
}

export interface CartesiaTtsRequestBody {
  model_id: string;
  transcript: string;
  voice: { mode: "id"; id: string };
  output_format: {
    container: "mp3";
    sample_rate: number;
    bit_rate: number;
  };
  language?: "en";
}

export function buildCartesiaTtsRequestBody(
  text: string,
  env: NodeJS.ProcessEnv = process.env,
): CartesiaTtsRequestBody {
  return {
    model_id: getCartesiaTtsModel(env),
    transcript: speechTranscript(text),
    voice: { mode: "id", id: getCartesiaVoiceId(env) },
    output_format: {
      container: "mp3",
      sample_rate: 44_100,
      bit_rate: 128_000,
    },
    language: "en",
  };
}

/** @deprecated Use hasCartesiaVoiceCredentials */
export const hasCartesiaTtsCredentials = hasCartesiaVoiceCredentials;

/** @deprecated Use hasOpenAiVoiceCredentials */
export const hasOpenAiTtsCredentials = hasOpenAiVoiceCredentials;

export type IntakeTtsBackend = PlatformVoiceBackend;