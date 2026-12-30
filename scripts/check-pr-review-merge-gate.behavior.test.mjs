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

function runGate({ decision, labels, reviewsJson }) {
  const dir = mkdtempSync(join(tmpdir(), "merge-gate-"));
  const ghPath = join(dir, "gh");
  const reviews = reviewsJson ?? "[]";
  writeFileSync(
    ghPath,
    `#!/usr/bin/env bash
set -euo pipefail
if [[ "$1" == "pr" && "$2" == "view" && "$*" == *reviewDecision* ]]; then
  printf '%s' '${decision}'
  exit 0
fi
if [[ "$1" == "pr" && "$2" == "view" && "$*" == *labels* ]]; then
  ${labels.length ? labels.map((l) => `printf '%s\\n' '${l}'\n`).join("") : "true"}
  exit 0
fi
if [[ "$1" == "api" && "$2" == *reviews* ]]; then
  jq -r '[.[] | select(.body != null and (.body | startswith("## PR risk review")))] | sort_by(.submitted_at) | last | .body // empty' <<'EOF'
${reviews}
EOF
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

const riskReview = (score, { blockers = [] } = {}) => {
  const lines = [`## PR risk review`, "", `**Risk:** high · **Score:** ${score}/100`];
  if (blockers.length > 0) {
    lines.push("", "### Blockers", ...blockers.map((b) => `- ${b}`));
  }
  return [
    {
      body: lines.join("\n"),
      submitted_at: "2026-01-01T00:00:00Z",
    },
  ];
};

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

  it("fails on CHANGES_REQUESTED when score exceeds max even with other labels", () => {
    assert.equal(
      runGate({
        decision: "CHANGES_REQUESTED",
        labels: ["review-false-low"],
        reviewsJson: JSON.stringify(riskReview(96)),
      }),
      1,
    );
  });

  it("passes when only procedural CI-wait blockers are listed", () => {
    assert.equal(
      runGate({
        decision: "CHANGES_REQUESTED",
        labels: [],
        reviewsJson: JSON.stringify(
          riskReview(22, {
            blockers: [
              "Required checks still pending (review, merge-when-ready); early opened review — do not auto-approve until green.",
            ],
          }),
        ),
      }),
      0,
    );
  });

  it("fails on CHANGES_REQUESTED when PR risk review lists blockers even with low score", () => {
    assert.equal(
      runGate({
        decision: "CHANGES_REQUESTED",
        labels: [],
        reviewsJson: JSON.stringify(riskReview(50, { blockers: ["failing check"] })),
      }),
      1,
    );
  });

  it("passes on CHANGES_REQUESTED when PR risk score is at most 95", () => {
    assert.equal(
      runGate({
        decision: "CHANGES_REQUESTED",
        labels: [],
        reviewsJson: JSON.stringify(riskReview(95)),
      }),
      0,
    );
  });

  it("fails on CHANGES_REQUESTED when PR risk score is above 95", () => {
    assert.equal(
      runGate({
        decision: "CHANGES_REQUESTED",
        labels: [],
        reviewsJson: JSON.stringify(riskReview(96)),
      }),
      1,
    );
  });

  it("fails on CHANGES_REQUESTED with no adjudication labels or risk review", () => {
    assert.equal(runGate({ decision: "CHANGES_REQUESTED", labels: [] }), 1);
  });
});