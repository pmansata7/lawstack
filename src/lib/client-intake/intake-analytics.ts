import { logAnalyticsEvent } from "@/lib/analytics/log-event";

export type IntakeVoiceSttPath = "browser" | "whisper" | "typed";

export async function logIntakeTurnLatency(
  organizationId: string,
  userId: string,
  latencyMs: number,
  props: {
    linkId: string;
    caseId: string | null;
    complete: boolean;
    casePrefillMs?: number;
    adaptiveMs?: number;
    parallelFirstTurn?: boolean;
  },
): Promise<void> {
  await logAnalyticsEvent(organizationId, userId, "intake.turn_latency_ms", {
    ...props,
    latencyMs: Math.round(latencyMs),
    ...(props.casePrefillMs != null ? { casePrefillMs: Math.round(props.casePrefillMs) } : {}),
    ...(props.adaptiveMs != null ? { adaptiveMs: Math.round(props.adaptiveMs) } : {}),
  });
}

export async function logIntakeVoiceSttPath(
  organizationId: string,
  userId: string,
  path: IntakeVoiceSttPath,
  props: { linkId: string; caseId: string | null },
): Promise<void> {
  await logAnalyticsEvent(organizationId, userId, "intake.voice_stt_path", {
    ...props,
    path,
  });
}

export async function logIntakeTtsStreamMs(
  organizationId: string,
  userId: string,
  durationMs: number,
  props: { linkId: string; streamed: boolean; textLength: number },
): Promise<void> {
  await logAnalyticsEvent(organizationId, userId, "intake.tts_stream_ms", {
    ...props,
    durationMs: Math.round(durationMs),
  });
}