import type { ClientIntakeQuestion } from "@/lib/client-intake/types";

export function resolveAssistantMessages(input: {
  assistantMessage?: string | null;
  spokenMessage?: string | null;
  complete: boolean;
  nextQuestions: ClientIntakeQuestion[];
}): { assistantMessage: string; spokenMessage: string } {
  const assistantMessage =
    input.assistantMessage?.trim() ||
    (input.complete
      ? "Thank you. Your legal team will review what you shared and follow up if anything else is needed."
      : input.nextQuestions[0]
        ? `Thanks for sharing that. ${input.nextQuestions[0].prompt}`
        : "Thanks — when you're ready, share a bit more detail.");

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