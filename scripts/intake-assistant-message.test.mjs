import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  clampForSpeech,
  resolveAssistantMessages,
} from "../src/lib/client-intake/assistant-message.ts";
import { publicIntakeTurnValidationError } from "../src/lib/client-intake/public-turn-validation.ts";

describe("resolveAssistantMessages", () => {
  it("prefers model spokenMessage for TTS", () => {
    const out = resolveAssistantMessages({
      assistantMessage: "Long screen copy with extra detail for the transcript.",
      spokenMessage: "Got it — one more thing.",
      complete: false,
      nextQuestions: [],
    });
    assert.equal(out.spokenMessage, "Got it — one more thing.");
    assert.match(out.assistantMessage, /Long screen copy/);
  });

  it("uses conversational fallback without verbatim catalog prompt", () => {
    const catalogPrompt =
      "What was the exact amount of your security deposit when you moved in?";
    const out = resolveAssistantMessages({
      complete: false,
      nextQuestions: [{ id: "deposit_amount", prompt: catalogPrompt }],
    });
    assert.ok(!out.assistantMessage.includes(catalogPrompt));
    assert.match(out.assistantMessage, /helps|full picture/i);
  });

  it("falls back to clamped assistantMessage for speech", () => {
    const long = "word ".repeat(200).trim();
    const out = resolveAssistantMessages({
      assistantMessage: long,
      complete: false,
      nextQuestions: [],
    });
    assert.ok(out.spokenMessage.length <= 504);
    assert.match(out.spokenMessage, /…$/);
  });
});

describe("clampForSpeech", () => {
  it("returns short text unchanged", () => {
    assert.equal(clampForSpeech("Hello there.", 500), "Hello there.");
  });
});

describe("publicIntakeTurnValidationError", () => {
  it("requires minimum typed narrative length", () => {
    assert.match(
      publicIntakeTurnValidationError({ narrative: "too short" }) ?? "",
      /20 characters/,
    );
  });

  it("allows shorter voice narratives", () => {
    assert.equal(
      publicIntakeTurnValidationError({
        narrative: "car accident yesterday",
        fromVoice: true,
      }),
      null,
    );
  });
});