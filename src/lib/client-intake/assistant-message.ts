import type { ClientIntakeQuestion } from "@/lib/client-intake/types";

export function resolveAssistantMessages(input: {
  assistantMessage?: string | null;
  spokenMessage?: string | null;
  complete: boolean;
  nextQuestions: ClientIntakeQuestion[];
}): { assistantMessage: string; spokenMessage: string } {
  const assistantMessage =
    input.assistantMessage?.trim() ||
    conversationalAssistantFallback(input.complete, input.nextQuestions[0]);

  const spokenMessage =
    input.spokenMessage?.trim() ||
    clampForSpeech(assistantMessage, 500);

  return { assistantMessage, spokenMessage };
}

/** Avoid reading catalog prompts verbatim in the transcript when the model omits assistantMessage. */
export function conversationalAssistantFallback(
  complete: boolean,
  nextQuestion?: ClientIntakeQuestion,
): string {
  if (complete) {
    return "Thank you. Your legal team will review what you shared and follow up if anything else is needed.";
  }
  if (nextQuestion) {
    return "Thanks — that helps. I have one more question so your legal team has the full picture.";
  }
  return "Thanks — when you're ready, share a bit more detail.";
}

export function clampForSpeech(text: string, maxChars: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxChars) return trimmed;
  const slice = trimmed.slice(0, maxChars);
  const lastSpace = slice.lastIndexOf(" ");
  return (lastSpace > maxChars * 0.6 ? slice.slice(0, lastSpace) : slice).trim() + "…";
}