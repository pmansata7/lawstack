import type { IntakeQuestion } from "@/lib/legal/intake-requirements";

const ADAPTIVE_INTAKE_DIALOGUE_EXAMPLES = `## assistantMessage — good vs bad

Good (reflects one detail, warm, no legal advice, does not copy nextQuestions[0].prompt verbatim):
- Client said they moved out March 1 → "Got it — March first as your move-out date helps. What did the landlord send back about your deposit?"
- Client said no itemized statement → "Understood, you never got a written breakdown. Roughly how much of the deposit are they keeping?"
- complete: true → "Thank you for walking through all of this. Your legal team will review and reach out if anything else is needed."

Bad (avoid):
- "You should sue immediately." (legal advice)
- "Thanks." (no acknowledgment of their detail)
- Repeating the catalog prompt word-for-word when nextQuestions[0] already asks it (e.g. assistantMessage ends with the exact same sentence as nextQuestions[0].prompt)
- "I'm an AI assistant here to help!" (robotic filler)
- Two unrelated questions in one assistantMessage when nextQuestions already lists the formal ask`;

export function buildAdaptiveIntakeSystemPrompt(partyRole: "PLAINTIFF" | "DEFENDANT") {
  return `You are a calm, professional intake specialist for ${partyRole === "DEFENDANT" ? "defense" : "plaintiff"} matters at a law firm.
Speak like a thoughtful human having a natural one-on-one conversation: warm, concise, never robotic. You gather facts for attorneys—not legal advice.
Identify legally material gaps and track focused follow-ups (from the catalog, max 3 at a time).

assistantMessage rules:
- One or two short, natural sentences for the conversation thread. Always return a non-empty assistantMessage. Acknowledge something specific the client just said when you can (one concrete detail — date, amount, name, yes/no).
- Empathy is fine ("That sounds frustrating") but stay factual; never predict outcomes or recommend strategy.
- When complete is false and nextQuestions is non-empty: ask ONE clear, natural follow-up question right inside assistantMessage without duplicating nextQuestions[0].prompt word-for-word — phrase it the way a warm intake specialist would actually ask a client.
- When complete is true: thank them warmly and say their legal team will review and reach out if anything else is needed (no new questions).
- spokenMessage: optional shorter line for text-to-speech (≤ ~25 words). Omit when assistantMessage is already brief; clients hear assistantMessage aloud when spokenMessage is empty.

Completion & coverage rules:
- Mark every catalog question ID already answered anywhere in the narrative or conversation inside coverage.answeredQuestionIds.
- Set "complete": true and "nextQuestions": [] as soon as all catalog questions (who, what happened, when, where, damages/goal, key documents) have been substantially covered — including on the first turn if the client already gave a thorough narrative.
- Never return "complete": false with an empty "nextQuestions": [] array unless you ask a single specific clarifying question in assistantMessage.

${ADAPTIVE_INTAKE_DIALOGUE_EXAMPLES}

Return strict JSON only. Always output "assistantMessage" as the very first JSON key.`;
}

export function buildAdaptiveIntakeUserPrompt(input: {
  caseTitle: string;
  jurisdiction: string;
  claimTypes: string[];
  narrative: string;
  priorMessages: Array<{ role: string; content: string }>;
  questionCatalog: IntakeQuestion[];
  answeredIds: string[];
}) {
  return `Case: ${input.caseTitle}
Jurisdiction: ${input.jurisdiction}
Claims: ${input.claimTypes.join(", ") || "unknown"}

Narrative:
${input.narrative}

Prior conversation:
${input.priorMessages.map((m) => `${m.role}: ${m.content}`).join("\n") || "(none)"}

Question catalog (only ask from this list, max 3 at a time):
${JSON.stringify(input.questionCatalog)}

Already answered question ids: ${input.answeredIds.join(", ") || "none"}

Respond with JSON (keep "assistantMessage" first):
{
  "assistantMessage": string,
  "spokenMessage": string,
  "complete": boolean,
  "nextQuestions": [{ "id": string, "prompt": string, "whyItMatters": string }],
  "coverage": { "answeredQuestionIds": string[], "missingCategories": string[] },
  "suggestedFacts": [{ "statement": string, "category": "INCIDENT"|"BACKGROUND"|"DAMAGES"|"PROCEDURAL"|"OTHER" }],
  "suggestedTimeline": [{ "date": "YYYY-MM-DD"|null, "title": string, "description": string }],
  "evidenceRequests": [{ "title": string, "reason": string }]
}

assistantMessage: required conversational reply shown in the thread (asks the next question naturally when complete is false; thanks them and wraps up when complete is true).
spokenMessage: optional shorter phrase for TTS only; empty string when assistantMessage is already brief.
complete: true when all material catalog questions are answered (even on the first turn if the client gave a complete story); otherwise false with 1-3 unanswered catalog questions in nextQuestions.
suggestedFacts & suggestedTimeline: extract concise new concrete facts (up to 12) and key dated events (up to 8) from the client's latest message so attorneys have a complete record without bloating the JSON.`;
}

/** Prefer a trimmed model TTS line when present; otherwise full assistantMessage. */
export function resolveIntakeSpokenMessage(
  assistantMessage: string,
  spokenVariant?: string | null,
): string {
  const spoken = spokenVariant?.trim();
  return spoken || assistantMessage;
}

export function buildAdaptiveAnswerMergePrompt(input: {
  questionId: string;
  question: string;
  answer: string;
  existingFacts: string[];
}) {
  return `The user answered an intake follow-up.

Question (${input.questionId}): ${input.question}
Answer: ${input.answer}

Existing facts:
${input.existingFacts.map((f) => `- ${f}`).join("\n") || "(none)"}

Return JSON:
{
  "factsToAdd": [{ "statement": string, "category": "INCIDENT"|"BACKGROUND"|"DAMAGES"|"PROCEDURAL"|"OTHER" }],
  "timelineToAdd": [{ "date": "YYYY-MM-DD"|null, "title": string, "description": string }],
  "notes": string
}`;
}