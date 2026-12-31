import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { stickThreadScrollToBottom } from "../src/lib/client-intake/stick-thread-scroll.ts";

describe("stickThreadScrollToBottom", () => {
  it("scrolls to scrollHeight with smooth behavior by default", () => {
    let scrolled = null;
    const container = {
      scrollHeight: 420,
      scrollTo(opts) {
        scrolled = opts;
      },
    };
    stickThreadScrollToBottom(container);
    assert.deepEqual(scrolled, { top: 420, behavior: "smooth" });
  });

  it("uses auto behavior while streaming", () => {
    let scrolled = null;
    const container = {
      scrollHeight: 800,
      scrollTo(opts) {
        scrolled = opts;
      },
    };
    stickThreadScrollToBottom(container, { streaming: true });
    assert.deepEqual(scrolled, { top: 800, behavior: "auto" });
  });

  it("no-ops when container is missing", () => {
    assert.doesNotThrow(() => stickThreadScrollToBottom(null));
  });
});