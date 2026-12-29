import type { ClientIntakeQuestion } from "@/lib/client-intake/types";

const DEFAULT_COMPLETE_MESSAGE =
  "Thank you. Your legal team will review what you shared and follow up if anything else is needed.";

/** Short transcript line when the model omits assistantMessage — avoids duplicating catalog prompts. */
export function intakeAssistantMessageFallback(
  complete: boolean,
  nextQuestions: ClientIntakeQuestion[],
): string {
  if (complete) return DEFAULT_COMPLETE_MESSAGE;
  if (nextQuestions.length > 0) {
    return "Got it — that helps. I have one more question for you below.";
  }
  return "When you're ready, share a bit more detail.";
}

export function resolveAssistantMessages(input: {
  assistantMessage?: string | null;
  spokenMessage?: string | null;
  complete: boolean;
  nextQuestions: ClientIntakeQuestion[];
}): { assistantMessage: string; spokenMessage: string } {
  const assistantMessage =
    input.assistantMessage?.trim() ||
    intakeAssistantMessageFallback(input.complete, input.nextQuestions);

  const spokenMessage =
    input.spokenMessage?.trim() ||
    clampForSpeech(assistantMessage, 500);

  return { assistantMessage, spokenMessage };
}

export function clampForSpeech(text: string, maxChars: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxChars) return trimmed;
  const slice = trimmed.slice(0, maxChars);
  const lastSpace = slice.lastIndexOf(" ");
  return (lastSpace > maxChars * 0.6 ? slice.slice(0, lastSpace) : slice).trim() + "…";
}