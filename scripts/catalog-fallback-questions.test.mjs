import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { catalogFallbackQuestions } from "../src/lib/adaptive-intake/fallback-questions.ts";

const catalog = [
  { id: "a", prompt: "First?", category: "facts" },
  { id: "b", prompt: "Second?", category: "facts", evidenceHint: "Why B" },
  { id: "c", prompt: "Third?", category: "damages" },
];

describe("catalogFallbackQuestions", () => {
  it("skips answered ids and respects limit", () => {
    const out = catalogFallbackQuestions(catalog, ["a"], 2);
    assert.deepEqual(out.map((q) => q.id), ["b", "c"]);
    assert.equal(out[0].whyItMatters, "Why B");
  });

  it("returns empty when everything is answered", () => {
    assert.deepEqual(catalogFallbackQuestions(catalog, ["a", "b", "c"]), []);
  });
});