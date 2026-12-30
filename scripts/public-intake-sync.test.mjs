import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  publicIntakeMetaReflectsPendingTurn,
  turnPayloadFromPublicIntakeMeta,
} from "../src/lib/client-intake/public-intake-sync.ts";

describe("publicIntakeMetaReflectsPendingTurn", () => {
  const welcomeOnly = {
    complete: false,
    progress: 0,
    pendingQuestions: [],
    transcript: [{ role: "assistant", text: "Welcome." }],
  };

  it("detects applied narrative by matching user transcript line", () => {
    assert.equal(
      publicIntakeMetaReflectsPendingTurn(
        {
          complete: false,
          pendingQuestions: [{ id: "q1", prompt: "When?" }],
          transcript: [
            { role: "assistant", text: "Welcome." },
            { role: "user", text: "Invoice unpaid" },
            { role: "assistant", text: "Thanks." },
          ],
        },
        { narrative: "Invoice unpaid" },
      ),
      true,
    );
  });

  it("does not skip retry when prior user turns exist but this narrative is missing", () => {
    assert.equal(
      publicIntakeMetaReflectsPendingTurn(
        {
          complete: false,
          progress: 40,
          pendingQuestions: [{ id: "q2", prompt: "Amount?" }],
          transcript: [
            { role: "assistant", text: "Welcome." },
            { role: "user", text: "Invoice unpaid" },
            { role: "assistant", text: "When?" },
          ],
        },
        { narrative: "Brand new story" },
      ),
      false,
    );
  });

  it("detects applied answer without confusing an older user line", () => {
    assert.equal(
      publicIntakeMetaReflectsPendingTurn(
        {
          complete: false,
          transcript: [
            { role: "user", text: "Invoice unpaid" },
            { role: "user", text: "March 2024" },
          ],
        },
        { answer: { questionId: "when", answer: "March 2024" } },
      ),
      true,
    );
    assert.equal(
      publicIntakeMetaReflectsPendingTurn(
        {
          complete: false,
          transcript: [{ role: "user", text: "Invoice unpaid" }],
        },
        { answer: { questionId: "when", answer: "March 2024" } },
      ),
      false,
    );
  });

  it("stays false on welcome-only state", () => {
    assert.equal(publicIntakeMetaReflectsPendingTurn(welcomeOnly, { narrative: "Hi" }), false);
  });

  it("maps meta into post-turn client shape", () => {
    const payload = turnPayloadFromPublicIntakeMeta({
      complete: false,
      progress: 12,
      pendingQuestions: [{ id: "q1", prompt: "When?" }],
      transcript: [{ role: "user", text: "Story" }],
    });
    assert.equal(payload.nextQuestions[0].id, "q1");
    assert.equal(payload.progress, 12);
  });
});