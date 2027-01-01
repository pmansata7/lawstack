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

/** Matches `CompleteCard` copy in public-intake-flow (web type UI). */
export function intakeCompleteClosingText(): string {
  return "Thank you. We have what we need for now. Your legal team will review your answers and reach out if anything else is needed.";
}

export function intakeCompleteSpeech(): string {
  return `${intakeCompleteClosingText()} Goodbye.`;
}

/** Twilio `<Say>` stays readable; hard cap avoids TTS timeouts on long assistant lines. */
const TWILIO_SAY_MAX_CHARS = 500;

export function formatAssistantMessageForSpeech(
  message: string,
  maxChars: number = TWILIO_SAY_MAX_CHARS,
): string {
  const trimmed = message.replace(/\s+/g, " ").trim();
  if (trimmed.length <= maxChars) return trimmed;
  const slice = trimmed.slice(0, maxChars);
  const lastSpace = slice.lastIndexOf(" ");
  const shortened = (lastSpace > maxChars * 0.6 ? slice.slice(0, lastSpace) : slice).trim();
  return `${shortened}…`;
}

function assistantMessageIncludesQuestion(assistant: string, prompt: string): boolean {
  const normalizedAssistant = assistant.toLowerCase();
  const normalizedPrompt = prompt.trim().toLowerCase();
  if (!normalizedPrompt) return true;
  const snippet = normalizedPrompt.slice(0, Math.min(32, normalizedPrompt.length));
  return (
    normalizedAssistant.includes(normalizedPrompt) ||
    (snippet.length >= 8 && normalizedAssistant.includes(snippet))
  );
}

/** True when the text about to be read aloud already asks this question. */
export function intakeSpeechIncludesQuestion(text: string, prompt: string): boolean {
  return assistantMessageIncludesQuestion(text, prompt);
}

function textContainsQuestion(text: string): boolean {
  return /\?/.test(text);
}

/**
 * True when the speech already asks the follow-up. Models are prompted to
 * paraphrase the catalog question naturally in assistantMessage, so an exact
 * substring check misses it — any question mark means a question was asked and
 * reading the catalog prompt again would talk over/duplicate it.
 */
export function intakeSpeechCoversQuestion(text: string, prompt: string): boolean {
  if (!prompt.trim()) return true;
  return assistantMessageIncludesQuestion(text, prompt) || textContainsQuestion(text);
}

/**
 * Text the browser Talk panel should read aloud after a turn. Guarantees the
 * next question is spoken even when the model's shorter spokenMessage only
 * contains an acknowledgement, without repeating a question already asked in
 * the written assistantMessage.
 */
export function resolveIntakeTurnSpeechForWeb(input: {
  assistantMessage?: string | null;
  spokenMessage?: string | null;
  nextQuestion?: ClientIntakeQuestion | null;
}): string | null {
  const assistant = input.assistantMessage?.trim() ?? "";
  const spoken = input.spokenMessage?.trim() ?? "";
  let base = spoken || assistant;
  // Prefer the written reply when the spoken variant is just an acknowledgement
  // and the written reply already asks the follow-up question naturally.
  if (
    spoken &&
    assistant &&
    !textContainsQuestion(spoken) &&
    textContainsQuestion(assistant)
  ) {
    base = assistant;
  }
  const next = input.nextQuestion ?? null;
  const questionSpeech = next ? formatQuestionForSpeech(next) : null;

  if (!base) return questionSpeech ?? null;
  if (next && questionSpeech && !intakeSpeechCoversQuestion(base, next.prompt)) {
    return `${base} ${questionSpeech}`;
  }
  return base;
}

/**
 * Splits long text into sentence-sized chunks for speech synthesis. Chrome's
 * speechSynthesis cuts off utterances around 15 seconds, so speaking short
 * chunks sequentially keeps long replies from being truncated.
 */
export function splitTextForSpeech(text: string, maxChars = 180): string[] {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized) return [];
  if (normalized.length <= maxChars) return [normalized];

  const sentences = normalized.split(/(?<=[.!?])\s+/).filter(Boolean);
  const pieces: string[] = [];
  for (const sentence of sentences) {
    if (sentence.length <= maxChars) {
      pieces.push(sentence);
      continue;
    }
    let rest = sentence;
    while (rest.length > maxChars) {
      let cut = rest.lastIndexOf(" ", maxChars);
      if (cut < Math.floor(maxChars * 0.4)) cut = maxChars;
      pieces.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    if (rest) pieces.push(rest);
  }

  const chunks: string[] = [];
  let current = "";
  for (const piece of pieces) {
    if (!piece) continue;
    if (!current) {
      current = piece;
    } else if (`${current} ${piece}`.length <= maxChars) {
      current = `${current} ${piece}`;
    } else {
      chunks.push(current);
      current = piece;
    }
  }
  if (current) chunks.push(current);
  return chunks.length > 0 ? chunks : [normalized];
}

/** Text for Twilio `<Say>` after a non-complete public intake turn. */
export function resolveIntakeTurnSpeechForTwilio(input: {
  assistantMessage?: string | null;
  nextQuestion?: ClientIntakeQuestion | null;
  openingFallback: string;
}): string {
  const assistant = input.assistantMessage?.trim();
  const next = input.nextQuestion ?? null;
  const questionSpeech = next ? formatQuestionForSpeech(next) : null;

  if (assistant && next && questionSpeech) {
    if (!assistantMessageIncludesQuestion(assistant, next.prompt)) {
      return formatAssistantMessageForSpeech(`${assistant} ${questionSpeech}`);
    }
  }

  if (assistant) return formatAssistantMessageForSpeech(assistant);
  if (questionSpeech) return questionSpeech;
  return input.openingFallback;
}

/** Closing `<Say>` on complete — matches web assistant line plus phone goodbye. */
export function resolveIntakeCompleteSpeechForTwilio(assistantMessage?: string | null): string {
  const closing = assistantMessage?.trim() || intakeCompleteClosingText();
  const withGoodbye = /\bgoodbye[.!]?\s*$/i.test(closing) ? closing : `${closing} Goodbye.`;
  return formatAssistantMessageForSpeech(withGoodbye);
}

export function intakeErrorSpeech(message: string): string {
  return `${message} Please try again.`;
}

export function intakeNoSpeechHeard(): string {
  return "I did not catch that. Please speak again after the tone.";
}