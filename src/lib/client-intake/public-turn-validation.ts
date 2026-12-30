export type PublicIntakeTurnPayload = {
  narrative?: string;
  answer?: { questionId: string; answer: string };
  /** When true, allow shorter first narrative (voice transcription). */
  fromVoice?: boolean;
};

/** Client-safe validation before persistence / model calls. */
export function publicIntakeTurnValidationError(
  input: PublicIntakeTurnPayload,
  options?: { hasPriorNarrative?: boolean },
): string | null {
  const narrative = input.narrative?.trim();
  const answer = input.answer
    ? {
        questionId: input.answer.questionId,
        answer: input.answer.answer.trim(),
      }
    : undefined;

  if (!narrative && !answer) {
    return "Send a narrative or an answer to continue.";
  }

  if (options?.hasPriorNarrative) {
    return null;
  }

  const voiceNarrative = Boolean(input.fromVoice);
  if (narrative && narrative.length < 20 && !answer) {
    const wordCount = narrative.split(/\s+/).filter(Boolean).length;
    if (!voiceNarrative || (narrative.length < 3 && wordCount < 2)) {
      return voiceNarrative
        ? "Please speak a bit more so we can understand."
        : "Please share a bit more detail (at least 20 characters).";
    }
  }
  return null;
}