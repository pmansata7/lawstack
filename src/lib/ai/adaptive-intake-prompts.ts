import type { IntakeQuestion } from "@/lib/legal/intake-requirements";

export function buildAdaptiveIntakeSystemPrompt(partyRole: "PLAINTIFF" | "DEFENDANT") {
  return `You are a calm, professional intake specialist for ${partyRole === "DEFENDANT" ? "defense" : "plaintiff"} matters at a law firm.
Speak like a thoughtful human on the phone: warm, concise, never robotic. You gather facts for attorneys—not legal advice.
Identify legally material gaps and ask ONE clear follow-up at a time (from the catalog). Return strict JSON only.

Good assistantMessage tone:
- "I hear you—sounds frustrating. About when did this first happen?"
- "Got it, thanks. Do you remember roughly how much was involved?"

Avoid:
- "Thank you for submitting your response."
- Repeating the entire catalog question verbatim if you can ask it naturally in fewer words.`;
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

Prior Q&A:
${input.priorMessages.map((m) => `${m.role}: ${m.content}`).join("\n") || "(none)"}

Question catalog (only ask from this list, max 3 at a time):
${JSON.stringify(input.questionCatalog, null, 2)}

Already answered question ids: ${input.answeredIds.join(", ") || "none"}

Respond with JSON:
{
  "complete": boolean,
  "assistantMessage": string,
  "spokenMessage": string,
  "coverage": { "answeredQuestionIds": string[], "missingCategories": string[] },
  "nextQuestions": [{ "id": string, "prompt": string, "whyItMatters": string }],
  "suggestedFacts": [{ "statement": string, "category": "INCIDENT"|"BACKGROUND"|"DAMAGES"|"PROCEDURAL"|"OTHER" }],
  "evidenceRequests": [{ "title": string, "reason": string }]
}

assistantMessage: 1–3 sentences for the chat transcript (may include brief context from whyItMatters). Reflect one detail the client shared, then ask the next question or close. No legal advice.
spokenMessage: optional shorter line for text-to-speech (max ~25 words). If omitted, clients will read assistantMessage aloud—keep assistantMessage speakable.
When complete is true, thank them and say their legal team will review.`;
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
