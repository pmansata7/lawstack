import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  formatAssistantMessageForSpeech,
  formatQuestionForSpeech,
  intakeCompleteClosingText,
  intakeCompleteSpeech,
  intakeOpeningSpeech,
  resolveIntakeCompleteSpeechForTwilio,
  resolveIntakeTurnSpeechForTwilio,
} from "../src/lib/client-intake/voice-speech.ts";

describe("client intake voice speech", () => {
  it("formats questions with optional context", () => {
    const short = formatQuestionForSpeech({ id: "q1", prompt: "When did this occur?" });
    assert.equal(short, "When did this occur?");
    const long = formatQuestionForSpeech({
      id: "q2",
      prompt: "Who was involved?",
      whyItMatters: "We need parties for service.",
    });
    assert.match(long, /Who was involved/);
    assert.match(long, /service/);
  });

  it("builds opening copy for new vs returning sessions", () => {
    assert.match(intakeOpeningSpeech("Acme Law", false), /describe what this matter/);
    assert.match(intakeOpeningSpeech("Acme Law", true), /next questions/);
  });

  it("truncates long assistant lines for TTS", () => {
    const long = "word ".repeat(120).trim();
    const spoken = formatAssistantMessageForSpeech(long, 80);
    assert.ok(spoken.length <= 82);
    assert.match(spoken, /…$/);
    const defaultCap = formatAssistantMessageForSpeech("x".repeat(600));
    assert.ok(defaultCap.length <= 501);
  });

  it("aligns phone complete fallback with web CompleteCard copy", () => {
    assert.match(intakeCompleteClosingText(), /what we need for now/);
    assert.match(intakeCompleteSpeech(), /Goodbye/);
  });

  it("resolves Twilio turn speech with ack-only assistant line", () => {
    const spoken = resolveIntakeTurnSpeechForTwilio({
      assistantMessage: "Got it, thanks.",
      nextQuestion: { id: "q1", prompt: "When did this occur?" },
      openingFallback: "Please describe your matter.",
    });
    assert.match(spoken, /Got it/);
    assert.match(spoken, /When did this occur/);
  });

  it("appends goodbye once on complete speech", () => {
    const spoken = resolveIntakeCompleteSpeechForTwilio("Thank you for your time.");
    assert.match(spoken, /Thank you for your time/);
    assert.match(spoken, /Goodbye/i);
    assert.equal(
      resolveIntakeCompleteSpeechForTwilio("All set. Goodbye!").toLowerCase(),
      "all set. goodbye!",
    );
  });
});