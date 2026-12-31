import type { IntakeTranscriptEntry } from "./transcript";

export type PublicIntakeTurnOkBody = {
  complete: boolean;
  nextQuestions: Array<{ id: string; prompt: string; whyItMatters?: string }>;
  evidenceRequests: Array<{ title: string; reason: string }>;
  progress: number;
  assistantMessage: string | null;
  spokenMessage: string | null;
  transcript: IntakeTranscriptEntry[];
  meta?: unknown;
};

/** Stable JSON body for POST /api/public/intake/[token] on success. */
export function buildPublicIntakeTurnResponse(result: PublicIntakeTurnOkBody) {
  return {
    complete: result.complete,
    nextQuestions: result.nextQuestions,
    evidenceRequests: result.evidenceRequests,
    progress: result.progress,
    assistantMessage: result.assistantMessage,
    spokenMessage: result.spokenMessage,
    transcript: result.transcript,
    ...(result.meta !== undefined ? { meta: result.meta } : {}),
  };
}