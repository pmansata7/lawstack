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

  it("returns empty object on invalid short non-conversational text without throwing", () => {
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

  it("recovers completed fields from truncated adaptive JSON", () => {
    const truncated =
      '{"assistantMessage":"Thanks — I have March 18 in San Jose with Northstar noted. Roughly how much are you out financially?","complete":false,"nextQuestions":[{"id":"damages_amount","prompt":"What damages are you seeking?"}],"coverage":{"answeredQuestionIds":["incident_date","venue_facts","opposing_identity"]},"suggestedFacts":[{"statement":"Incident occurred on March 18';
    const parsed = parseAdaptiveTurnJson(truncated);
    assert.equal(hasUsableAdaptiveTurn(parsed), true);
    assert.match(parsed.assistantMessage ?? "", /Northstar noted/);
    assert.equal(parsed.complete, false);
    assert.deepEqual(parsed.nextQuestions, [
      { id: "damages_amount", prompt: "What damages are you seeking?" },
    ]);
    assert.deepEqual(parsed.coverage?.answeredQuestionIds, [
      "incident_date",
      "venue_facts",
      "opposing_identity",
    ]);
  });

  it("parses JSON with trailing commas and trailing prose containing braces", () => {
    const raw =
      '{"assistantMessage":"Thanks! Do you have copies of the contract?","complete":false,"nextQuestions":[{"id":"key_documents","prompt":"Docs?",},],}\nNote: {metadata ignored}';
    const parsed = parseAdaptiveTurnJson(raw);
    assert.equal(parsed.assistantMessage, "Thanks! Do you have copies of the contract?");
    assert.equal(parsed.nextQuestions?.[0]?.id, "key_documents");
  });

  it("preserves plain conversational prose when the model omits JSON wrapping", () => {
    const prose =
      "Thanks for sharing the details about Northstar Logistics in San Jose. Roughly how much in losses are you hoping to recover?";
    const parsed = parseAdaptiveTurnJson(prose);
    assert.equal(parsed.assistantMessage, prose);
    assert.equal(hasUsableAdaptiveTurn(parsed), true);
  });
});