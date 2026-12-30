import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  hasUsableAdaptiveTurn,
  parseAdaptiveTurnJson,
} from "../src/lib/adaptive-intake/parse-adaptive-turn.ts";

describe("parseAdaptiveTurnJson", () => {
  it("reads assistantMessage and nextQuestions from model JSON", () => {
    const parsed = parseAdaptiveTurnJson(
      JSON.stringify({
        complete: false,
        assistantMessage: "Got it — when did this happen?",
        nextQuestions: [{ id: "when", prompt: "When did this occur?" }],
        coverage: { answeredQuestionIds: ["parties"] },
      }),
    );
    assert.equal(parsed.assistantMessage, "Got it — when did this happen?");
    assert.equal(parsed.nextQuestions?.[0]?.id, "when");
    assert.deepEqual(parsed.coverage?.answeredQuestionIds, ["parties"]);
    assert.equal(hasUsableAdaptiveTurn(parsed), true);
  });

  it("returns empty object on invalid JSON without throwing", () => {
    const parsed = parseAdaptiveTurnJson("not json");
    assert.deepEqual(parsed, {});
    assert.equal(hasUsableAdaptiveTurn(parsed), false);
  });

  it("parses JSON wrapped in markdown fences", () => {
    const parsed = parseAdaptiveTurnJson(
      "```json\n{\"complete\":true,\"assistantMessage\":\"Thanks — we will review.\"}\n```",
    );
    assert.equal(parsed.complete, true);
    assert.match(parsed.assistantMessage ?? "", /review/i);
  });

  it("salvages assistantMessage, complete, nextQuestions, and coverage when JSON truncates mid-timeline", () => {
    const truncated = `{
      "assistantMessage": "Thank you for sharing the four PDFs and timeline. Your legal team has everything needed to review.",
      "spokenMessage": "Thanks — your legal team will review everything.",
      "complete": true,
      "nextQuestions": [],
      "coverage": { "answeredQuestionIds": ["incident_date", "venue_facts", "opposing_identity", "damages_amount", "key_documents"], "missingCategories": [] },
      "suggestedFacts": [{ "statement": "Employee uploaded four PDFs.", "category": "BACKGROUND" }],
      "suggestedTimeline": [{ "date": "2026-11-10", "title": "PIP notice issued", "description": "Truncated mid-sentence`;

    const parsed = parseAdaptiveTurnJson(truncated);
    assert.equal(hasUsableAdaptiveTurn(parsed), true);
    assert.equal(parsed.complete, true);
    assert.match(parsed.assistantMessage ?? "", /four PDFs/);
    assert.equal(parsed.spokenMessage, "Thanks — your legal team will review everything.");
    assert.deepEqual(parsed.nextQuestions, []);
    assert.equal(parsed.coverage?.answeredQuestionIds?.length, 5);
    assert.equal(parsed.suggestedFacts?.length, 1);
  });
});