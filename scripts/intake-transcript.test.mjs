import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildIntakeTranscript,
  INTAKE_WELCOME_MESSAGE,
  visibleTranscriptEntries,
} from "../src/lib/client-intake/transcript.ts";

describe("intake transcript", () => {
  it("starts with welcome and formats stored user lines", () => {
    const entries = buildIntakeTranscript([
      { role: "user", content: "Narrative: They never paid the invoice." },
      { role: "assistant", content: "Thanks for sharing that. When did this occur?" },
    ]);
    assert.equal(entries[0].text, INTAKE_WELCOME_MESSAGE);
    assert.equal(entries[1].role, "user");
    assert.match(entries[1].text, /never paid/);
    assert.equal(entries[2].role, "assistant");
  });

  it("extracts multiline answers from stored Q/A lines", () => {
    const entries = buildIntakeTranscript([
      {
        role: "user",
        content: "Q (itemized_statement): Did the landlord send an itemized statement?\nA: No.\nThey never mailed anything.",
      },
    ]);
    assert.equal(entries[1].role, "user");
    assert.match(entries[1].text, /never mailed/);
  });

  it("keeps welcome alone but drops it after real turns", () => {
    const welcomeOnly = visibleTranscriptEntries([
      { role: "assistant", text: INTAKE_WELCOME_MESSAGE },
    ]);
    assert.equal(welcomeOnly.length, 1);
    assert.equal(welcomeOnly[0].text, INTAKE_WELCOME_MESSAGE);

    const withTurns = visibleTranscriptEntries([
      { role: "assistant", text: INTAKE_WELCOME_MESSAGE },
      { role: "user", text: "Contract dispute over a roof repair." },
      { role: "assistant", text: "When did the work finish?" },
    ]);
    assert.equal(withTurns.length, 2);
    assert.equal(withTurns[0].role, "user");
  });

  it("captures multiline Q&A answers", () => {
    const entries = buildIntakeTranscript([
      {
        role: "user",
        content: "Q (damage): What are your damages?\nA: Medical bills\nand lost wages.",
      },
    ]);
    assert.equal(entries[1].role, "user");
    assert.match(entries[1].text, /Medical bills/);
    assert.match(entries[1].text, /lost wages/);
  });
});