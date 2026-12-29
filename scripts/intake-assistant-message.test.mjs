import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  clampForSpeech,
  intakeAssistantMessageFallback,
  resolveAssistantMessages,
} from "../src/lib/client-intake/assistant-message.ts";
import { resolveIntakeAssistantMessage } from "../src/lib/client-intake/resolve-assistant-message.ts";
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

  it("does not paste catalog prompt into assistantMessage fallback", () => {
    const prompt = "When did the key incident or breach occur (exact or approximate date)?";
    const out = resolveAssistantMessages({
      complete: false,
      nextQuestions: [{ id: "incident_date", prompt }],
    });
    assert.doesNotMatch(out.assistantMessage, /key incident/);
    assert.match(out.assistantMessage, /one more question/i);
    const legacy = resolveIntakeAssistantMessage({}, [{ id: "x", prompt }], false);
    assert.equal(legacy, intakeAssistantMessageFallback(false, [{ id: "x", prompt }]));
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