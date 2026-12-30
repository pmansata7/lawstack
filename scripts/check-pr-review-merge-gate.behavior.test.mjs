import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const scriptPath = fileURLToPath(
  new URL("./check-pr-review-merge-gate.sh", import.meta.url),
);

function runGate({ decision, labels }) {
  const dir = mkdtempSync(join(tmpdir(), "merge-gate-"));
  const ghPath = join(dir, "gh");
  writeFileSync(
    ghPath,
    `#!/usr/bin/env bash
set -euo pipefail
if [[ "$*" == *reviewDecision* ]]; then
  printf '%s' '${decision}'
  exit 0
fi
if [[ "$*" == *labels* ]]; then
  ${labels.length ? labels.map((l) => `printf '%s\\n' '${l}'\n`).join("") : "true"}
  exit 0
fi
echo "unexpected gh invocation: $*" >&2
exit 2
`,
  );
  chmodSync(ghPath, 0o755);
  try {
    execFileSync("bash", [scriptPath, "186"], {
      env: {
        ...process.env,
        PATH: `${dir}:${process.env.PATH}`,
        GH_REPO: "owner/repo",
      },
      encoding: "utf8",
    });
    return 0;
  } catch (error) {
    return error.status ?? 1;
  }
}

describe("check-pr-review-merge-gate.sh behavior", () => {
  it("passes when reviewDecision is not CHANGES_REQUESTED", () => {
    assert.equal(runGate({ decision: "APPROVED", labels: [] }), 0);
  });

  it("passes on CHANGES_REQUESTED when review-false-high is set", () => {
    assert.equal(
      runGate({ decision: "CHANGES_REQUESTED", labels: ["review-false-high"] }),
      0,
    );
  });

  it("fails on CHANGES_REQUESTED when only review-false-low is set", () => {
    assert.equal(
      runGate({ decision: "CHANGES_REQUESTED", labels: ["review-false-low"] }),
      1,
    );
  });

  it("fails on CHANGES_REQUESTED with no adjudication labels", () => {
    assert.equal(runGate({ decision: "CHANGES_REQUESTED", labels: [] }), 1);
  });
});