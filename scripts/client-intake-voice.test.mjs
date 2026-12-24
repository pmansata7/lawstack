import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  formatQuestionForSpeech,
  intakeOpeningSpeech,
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
});