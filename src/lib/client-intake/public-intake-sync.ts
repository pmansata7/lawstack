export type PublicIntakeSyncMeta = {
  complete: boolean;
  progress?: number;
  pendingQuestions?: Array<{ id: string; prompt: string; whyItMatters?: string }>;
  evidenceNeeds?: Array<{ title: string; reason: string }>;
  transcript?: Array<{ role: "user" | "assistant"; text: string }>;
};

/** True when the server likely already applied a turn (safe to skip POST retry). */
export function publicIntakeMetaShowsAppliedTurn(meta: PublicIntakeSyncMeta): boolean {
  const hasUserTurn = (meta.transcript ?? []).some((entry) => entry.role === "user");
  return (
    hasUserTurn ||
    (meta.pendingQuestions ?? []).length > 0 ||
    (meta.progress ?? 0) > 0 ||
    meta.complete
  );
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