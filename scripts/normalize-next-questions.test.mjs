import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizeNextQuestions } from "../src/lib/adaptive-intake/normalize-next-questions.ts";

const fallback = [{ id: "fb", prompt: "Fallback?" }];

describe("normalizeNextQuestions", () => {
  it("returns empty when complete", () => {
    assert.deepEqual(
      normalizeNextQuestions([{ id: "x", prompt: "Ignored" }], fallback, true),
      [],
    );
  });

  it("drops malformed rows and uses fallback", () => {
    assert.deepEqual(
      normalizeNextQuestions([{ id: "", prompt: "bad" }, { foo: 1 }], fallback, false),
      fallback,
    );
  });

  it("keeps valid model questions", () => {
    const out = normalizeNextQuestions(
      [{ id: "q1", prompt: "Valid?", whyItMatters: "  matters " }],
      fallback,
      false,
    );
    assert.deepEqual(out, [{ id: "q1", prompt: "Valid?", whyItMatters: "matters" }]);
  });

  it("filters out already-answered and duplicate question ids from model output and fallback", () => {
    const out = normalizeNextQuestions(
      [
        { id: "incident_date", prompt: "When did it happen?" },
        { id: "damages_amount", prompt: "What are your damages?" },
        { id: "damages_amount", prompt: "Duplicate?" },
      ],
      [
        { id: "incident_date", prompt: "When?" },
        { id: "key_documents", prompt: "Docs?" },
      ],
      false,
      ["incident_date"],
    );
    assert.deepEqual(out, [{ id: "damages_amount", prompt: "What are your damages?" }]);

    const allAnswered = normalizeNextQuestions(
      [{ id: "incident_date", prompt: "When?" }],
      [{ id: "incident_date", prompt: "When?" }],
      false,
      ["incident_date"],
    );
    assert.deepEqual(allAnswered, []);
  });
});