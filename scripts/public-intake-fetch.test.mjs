import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { publicIntakeFetchErrorMessage } from "../src/lib/client-intake/public-intake-fetch.ts";

describe("publicIntakeFetchErrorMessage", () => {
  it("rewrites Safari Load failed", () => {
    const msg = publicIntakeFetchErrorMessage(new Error("Load failed"));
    assert.match(msg, /connection dropped/i);
    assert.doesNotMatch(msg, /load failed/i);
  });

  it("preserves server error copy", () => {
    assert.equal(
      publicIntakeFetchErrorMessage(new Error("Intake is busy right now.")),
      "Intake is busy right now.",
    );
  });

  it("rewrites other common browser network errors", () => {
    for (const raw of ["Failed to fetch", "NetworkError when attempting to fetch resource."]) {
      assert.match(publicIntakeFetchErrorMessage(new Error(raw)), /connection dropped/i);
    }
  });
});