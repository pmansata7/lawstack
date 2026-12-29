import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  markIntakeTalkFromUserGesture,
  consumeIntakeTalkFromUserGesture,
  registerIntakeListenStarter,
  unregisterIntakeListenStarter,
  startIntakeListenIfGestured,
} from "../src/lib/client-intake/intake-talk-gesture.ts";

describe("intake talk gesture", () => {
  it("consumes a pending Talk tab gesture only once", () => {
    assert.equal(consumeIntakeTalkFromUserGesture(), false);
    markIntakeTalkFromUserGesture();
    assert.equal(consumeIntakeTalkFromUserGesture(), true);
    assert.equal(consumeIntakeTalkFromUserGesture(), false);
  });

  it("starts listen only when gesture pending and starter registered", () => {
    let started = 0;
    registerIntakeListenStarter(() => {
      started += 1;
    });
    assert.equal(startIntakeListenIfGestured(), false);
    markIntakeTalkFromUserGesture();
    assert.equal(startIntakeListenIfGestured(), true);
    assert.equal(started, 1);
    assert.equal(startIntakeListenIfGestured(), false);
    unregisterIntakeListenStarter();
  });
});