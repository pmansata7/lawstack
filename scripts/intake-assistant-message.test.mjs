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

  it("uses conversational in-thread question when model omits assistantMessage", () => {
    const prompt = "When did the key incident or breach occur (exact or approximate date)?";
    const out = resolveAssistantMessages({
      complete: false,
      nextQuestions: [{ id: "incident_date", prompt }],
    });
    assert.doesNotMatch(out.assistantMessage, /one more question for you below/i);
    assert.doesNotMatch(out.assistantMessage, /\(exact or approximate date\)/i);
    assert.match(out.assistantMessage, /\?$/);
    const legacy = resolveIntakeAssistantMessage({}, [{ id: "incident_date", prompt }], false);
    assert.equal(
      legacy,
      intakeAssistantMessageFallback(false, [{ id: "incident_date", prompt }]),
    );

    const custom = resolveAssistantMessages({
      complete: false,
      nextQuestions: [
        { id: "custom_gap", prompt: "What damages are you seeking (categories and amounts)?" },
      ],
    });
    assert.doesNotMatch(custom.assistantMessage, /\(categories and amounts\)/i);
    assert.match(custom.assistantMessage, /What damages are you seeking\?$/);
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