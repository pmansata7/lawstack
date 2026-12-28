import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { chronologicalTimelineWindow } from "../src/lib/cases/facts-timeline-window.ts";

describe("chronologicalTimelineWindow", () => {
  it("reverses newest-first rows to ascending order", () => {
    const input = [
      { id: "c", date: "2026-01-03" },
      { id: "b", date: "2026-01-02" },
      { id: "a", date: "2026-01-01" },
    ];
    const out = chronologicalTimelineWindow(input);
    assert.deepEqual(
      out.map((row) => row.id),
      ["a", "b", "c"],
    );
  });
});