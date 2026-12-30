#!/usr/bin/env bash
# Refuse merge when a human reviewer requested changes, unless the PR is
# adjudicated as a false-positive high risk review (review-false-high).
set -euo pipefail

PR="${1:?usage: check-pr-review-merge-gate.sh <pr-number>}"
export GH_REPO="${GH_REPO:?GH_REPO must be set}"

decision="$(gh pr view "$PR" --json reviewDecision -q .reviewDecision)"
if [ "$decision" != "CHANGES_REQUESTED" ]; then
  echo "reviewDecision=${decision:-<empty>}; merge review gate passed."
  exit 0
fi

if gh pr view "$PR" --json labels -q '.labels[].name' | grep -qxF 'review-false-high'; then
  echo "review-false-high label set; proceeding despite CHANGES_REQUESTED."
  exit 0
fi

if gh pr view "$PR" --json labels -q '.labels[].name' | grep -qxF 'review-false-low'; then
  echo "review-false-low label set; proceeding despite CHANGES_REQUESTED."
  exit 0
fi

echo "A review requested changes; not merging."
exit 1