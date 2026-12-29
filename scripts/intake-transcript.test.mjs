import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildIntakeTranscript, INTAKE_WELCOME_MESSAGE } from "../src/lib/client-intake/transcript.ts";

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