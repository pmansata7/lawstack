import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { coerceFactCategory } from "../src/lib/ai/fact-category.ts";

describe("coerceFactCategory", () => {
  it("accepts valid enum values case-insensitively", () => {
    assert.equal(coerceFactCategory("incident"), "INCIDENT");
    assert.equal(coerceFactCategory("WITNESS"), "WITNESS");
  });

  it("maps unknown categories to OTHER", () => {
    assert.equal(coerceFactCategory("parties"), "OTHER");
    assert.equal(coerceFactCategory(null), "OTHER");
  });
});