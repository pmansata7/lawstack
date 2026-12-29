import type { IntakeVoiceSttPath } from "./intake-analytics.ts";

/** Best-effort client hint; ignore unknown values (public POST is spoofable). */
export function parsePublicIntakeVoiceSttPath(raw: unknown): IntakeVoiceSttPath | undefined {
  if (raw === "browser" || raw === "whisper") return raw;
  return undefined;
}

export function resolveIntakeVoiceSttPathForTelemetry(input: {
  voiceSttPath?: IntakeVoiceSttPath;
  fromVoice?: boolean;
}): IntakeVoiceSttPath {
  if (input.voiceSttPath === "browser" || input.voiceSttPath === "whisper") {
    return input.voiceSttPath;
  }
  if (input.fromVoice) return "browser";
  return "typed";
}