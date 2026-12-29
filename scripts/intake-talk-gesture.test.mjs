import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  markIntakeTalkFromUserGesture,
  consumeIntakeTalkFromUserGesture,
} from "../src/lib/client-intake/intake-talk-gesture.ts";

describe("intake talk gesture", () => {
  it("consumes a pending Talk tab gesture only once", () => {
    assert.equal(consumeIntakeTalkFromUserGesture(), false);
    markIntakeTalkFromUserGesture();
    assert.equal(consumeIntakeTalkFromUserGesture(), true);
    assert.equal(consumeIntakeTalkFromUserGesture(), false);
  });
});