import type { ClientIntakeQuestion } from "@/lib/client-intake/types";

const DEFAULT_COMPLETE_MESSAGE =
  "Thank you. Your legal team will review what you shared and follow up if anything else is needed.";

const CONVERSATIONAL_FALLBACK_BY_ID: Record<string, string> = {
  incident_date:
    "Thanks for sharing that. Roughly when did this happen?",
  venue_facts:
    "Thanks — where did this take place, such as the city and state?",
  opposing_identity:
    "Got it. Who is the other person or company involved, and what is their role here?",
  damages_amount:
    "Thanks for walking through that. Roughly how much in losses or costs are you hoping to recover?",
  key_documents:
    "That helps clarify things. Do you have any contracts, emails, messages, receipts, or photos that back this up?",
  move_out_date:
    "Understood. When did you move out and turn in the keys?",
  itemized_statement:
    "Got it. Did the landlord ever send you a written itemized breakdown of deductions?",
  duty_breach:
    "Thanks for explaining. What do you feel they failed to do or handled carelessly?",
  causation_link:
    "Understood. How did what they did directly lead to your injury or financial loss?",
  contract_terms:
    "Thanks — which parts of the agreement did they fail to follow?",
  performance:
    "Got it. What had you already completed on your side, and what did they leave undone?",
  complaint_served:
    "Understood. When were you served with the complaint, and which court is it filed in?",
  admissions_denials:
    "Thanks for sharing that. Which parts of the claim do you agree with, and which parts do you dispute?",
  affirmative_defenses:
    "Got it. Are there any key reasons you believe the claim shouldn't move forward — for example, timing or an earlier agreement?",
  counterclaims:
    "Understood. Do you also have any claims of your own against them arising from this?",
};

function conversationalizePrompt(prompt: string): string {
  const cleaned = prompt
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .replace(/\s+([?.!,])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || prompt.trim();
}

/** Conversational in-thread fallback when the model omits assistantMessage. */
export function intakeAssistantMessageFallback(
  complete: boolean,
  nextQuestions: ClientIntakeQuestion[],
): string {
  if (complete) return DEFAULT_COMPLETE_MESSAGE;
  const next = nextQuestions[0];
  if (next) {
    const mapped = CONVERSATIONAL_FALLBACK_BY_ID[next.id];
    if (mapped) return mapped;
    const cleaned = conversationalizePrompt(next.prompt);
    if (cleaned) {
      return `Thanks for sharing that. ${cleaned}`;
    }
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