import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { resolveIntakeSpokenMessage } from "../src/lib/ai/adaptive-intake-prompts.ts";

describe("resolveIntakeSpokenMessage", () => {
  const assistant = "Thanks — I noted your move-out date. What happened with the deposit?";

  it("prefers a trimmed spokenVariant", () => {
    assert.equal(resolveIntakeSpokenMessage(assistant, "  Got it. What about the deposit?  "), "Got it. What about the deposit?");
  });

  it("falls back when spokenVariant is null, empty, or whitespace", () => {
    assert.equal(resolveIntakeSpokenMessage(assistant, null), assistant);
    assert.equal(resolveIntakeSpokenMessage(assistant, undefined), assistant);
    assert.equal(resolveIntakeSpokenMessage(assistant, ""), assistant);
    assert.equal(resolveIntakeSpokenMessage(assistant, "   \n  "), assistant);
  });
});