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
});