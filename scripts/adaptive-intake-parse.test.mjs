import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseAdaptiveTurnJson } from "../src/lib/adaptive-intake/parse-adaptive-turn.ts";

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
  });

  it("returns empty object on invalid JSON without throwing", () => {
    const parsed = parseAdaptiveTurnJson("not json");
    assert.deepEqual(parsed, {});
  });

  it("parses JSON wrapped in markdown fences", () => {
    const parsed = parseAdaptiveTurnJson(
      "```json\n{\"complete\":true,\"assistantMessage\":\"Thanks — we will review.\"}\n```",
    );
    assert.equal(parsed.complete, true);
    assert.match(parsed.assistantMessage ?? "", /review/i);
  });
});