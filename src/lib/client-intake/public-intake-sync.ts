export type PublicIntakeSyncMeta = {
  complete: boolean;
  progress?: number;
  pendingQuestions?: Array<{ id: string; prompt: string; whyItMatters?: string }>;
  evidenceNeeds?: Array<{ title: string; reason: string }>;
  transcript?: Array<{ role: "user" | "assistant"; text: string }>;
};

export type PublicIntakePendingTurn = {
  narrative?: string;
  answer?: { questionId: string; answer: string };
};

/**
 * True when synced meta already contains this specific submit payload (lost-response recovery).
 */
export function publicIntakeMetaReflectsPendingTurn(
  meta: PublicIntakeSyncMeta,
  turn: PublicIntakePendingTurn,
): boolean {
  const userLines = (meta.transcript ?? [])
    .filter((entry) => entry.role === "user")
    .map((entry) => entry.text.trim())
    .filter(Boolean);

  const narrative = turn.narrative?.trim();
  if (narrative) {
    return userLines.some((line) => line === narrative);
  }

  const answerText = turn.answer?.answer.trim();
  if (answerText) {
    return userLines.some((line) => line === answerText);
  }

  return false;
}

export function turnPayloadFromPublicIntakeMeta(meta: PublicIntakeSyncMeta) {
  return {
    complete: meta.complete,
    nextQuestions: meta.pendingQuestions ?? [],
    progress: meta.progress ?? (meta.complete ? 100 : 0),
    evidenceRequests: meta.evidenceNeeds ?? [],
    transcript: meta.transcript ?? [],
    assistantMessage: null as string | null,
    spokenMessage: null as string | null,
  };
}