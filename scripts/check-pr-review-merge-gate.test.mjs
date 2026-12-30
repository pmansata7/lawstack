import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

describe("check-pr-review-merge-gate.sh", () => {
  it("allows merge override via review-false-high adjudication label", () => {
    const script = readFileSync(
      new URL("../scripts/check-pr-review-merge-gate.sh", import.meta.url),
      "utf8",
    );
    assert.match(script, /review-false-high/);
    assert.doesNotMatch(script, /review-false-low/);
    assert.match(script, /CHANGES_REQUESTED/);
    assert.match(script, /PR_RISK_AUTO_MERGE_MAX_SCORE/);
    assert.match(script, /\*\*Score:\*\*/);
  });

  it("auto-ship workflow uses the shared review gate script", () => {
    const workflow = readFileSync(
      new URL("../.github/workflows/auto-ship-marker.yml", import.meta.url),
      "utf8",
    );
    assert.match(workflow, /check-pr-review-merge-gate\.sh/);
  });
});