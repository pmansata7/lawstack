import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  publicIntakeMetaShowsAppliedTurn,
  turnPayloadFromPublicIntakeMeta,
} from "../src/lib/client-intake/public-intake-sync.ts";

describe("publicIntakeMetaShowsAppliedTurn", () => {
  it("detects applied turn from user transcript line", () => {
    assert.equal(
      publicIntakeMetaShowsAppliedTurn({
        complete: false,
        transcript: [{ role: "assistant", text: "Welcome." }, { role: "user", text: "Hi" }],
      }),
      true,
    );
  });

  it("stays false on welcome-only state", () => {
    assert.equal(
      publicIntakeMetaShowsAppliedTurn({
        complete: false,
        progress: 0,
        pendingQuestions: [],
        transcript: [{ role: "assistant", text: "Welcome." }],
      }),
      false,
    );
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