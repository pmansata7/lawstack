import type { ClientIntakeQuestion } from "@/lib/client-intake/types";

export function intakeOpeningSpeech(firmName: string, hasQuestions: boolean): string {
  if (hasQuestions) {
    return `Welcome back to ${firmName} secure intake. I will ask the next questions one at a time.`;
  }
  return `Welcome to ${firmName} secure intake. In your own words, please describe what this matter is about. Include key dates, names, amounts, and what you hope to achieve.`;
}

export function intakePinPromptSpeech(): string {
  return "Welcome. Please enter your six digit intake code on your keypad, then press pound.";
}

export function formatQuestionForSpeech(q: ClientIntakeQuestion): string {
  if (q.whyItMatters?.trim()) {
    return `${q.prompt} ${q.whyItMatters}`;
  }
  return q.prompt;
}

export function intakeCompleteSpeech(): string {
  return "Thank you. We have what we need for now. Your legal team will review your answers and reach out if anything else is needed. Goodbye.";
}

export function intakeErrorSpeech(message: string): string {
  return `${message} Please try again.`;
}

export function intakeNoSpeechHeard(): string {
  return "I did not catch that. Please speak again after the tone.";
}