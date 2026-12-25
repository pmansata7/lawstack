import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  compareEvalRuns,
  computeAssertionScore,
  computeRunMetrics,
  computeSuiteSummaries,
  formatEvalDuration,
  isAdminRole,
} from "../src/lib/evals/scoring.ts";

describe("isAdminRole", () => {
  it("allows OWNER and ADMIN roles (case-insensitive)", () => {
    assert.equal(isAdminRole("OWNER"), true);
    assert.equal(isAdminRole("ADMIN"), true);
    assert.equal(isAdminRole("admin"), true);
  });

  it("denies non-admin and missing roles", () => {
    assert.equal(isAdminRole("ATTORNEY"), false);
    assert.equal(isAdminRole("PARALEGAL"), false);
    assert.equal(isAdminRole("VIEWER"), false);
    assert.equal(isAdminRole(null), false);
    assert.equal(isAdminRole(undefined), false);
    assert.equal(isAdminRole(""), false);
  });
});

describe("computeAssertionScore", () => {
  it("computes weighted percentage score rounded to one decimal", () => {
    const score = computeAssertionScore([
      { name: "a", pass: true, weight: 3 },
      { name: "b", pass: false, weight: 1 },
      { name: "c", pass: true, weight: 2 },
    ]);
    assert.equal(score, 83.3);
  });

  it("returns 0 for empty assertion list", () => {
    assert.equal(computeAssertionScore([]), 0);
  });
});

describe("computeSuiteSummaries & computeRunMetrics", () => {
  it("aggregates pass rates, scores, skipped cases, durations, and tokens", () => {
    const results = [
      {
        suiteId: "s1",
        suiteName: "Suite One",
        caseId: "c1",
        caseName: "Case 1",
        category: "deterministic",
        passed: true,
        skipped: false,
        score: 100,
        durationMs: 12,
        promptTokens: 0,
        completionTokens: 0,
        assertions: [],
      },
      {
        suiteId: "s1",
        suiteName: "Suite One",
        caseId: "c2",
        caseName: "Case 2",
        category: "deterministic",
        passed: false,
        skipped: false,
        score: 50,
        durationMs: 18,
        promptTokens: 0,
        completionTokens: 0,
        assertions: [],
      },
      {
        suiteId: "s2",
        suiteName: "Suite Two",
        caseId: "c3",
        caseName: "Case 3",
        category: "live_ai",
        passed: true,
        skipped: true,
        score: 0,
        durationMs: 0,
        promptTokens: 0,
        completionTokens: 0,
        assertions: [],
      },
      {
        suiteId: "s2",
        suiteName: "Suite Two",
        caseId: "c4",
        caseName: "Case 4",
        category: "live_ai",
        passed: true,
        skipped: false,
        score: 90,
        durationMs: 1200,
        promptTokens: 450,
        completionTokens: 210,
        assertions: [],
      },
    ];

    const suites = computeSuiteSummaries(results);
    assert.equal(suites.length, 2);
    assert.equal(suites[0].passRate, 50);
    assert.equal(suites[0].avgScore, 75);
    assert.equal(suites[1].skipped, 1);
    assert.equal(suites[1].passRate, 100);
    assert.equal(suites[1].avgScore, 90);

    const metrics = computeRunMetrics(results);
    assert.equal(metrics.status, "FAILED");
    assert.equal(metrics.totalCases, 4);
    assert.equal(metrics.passedCases, 2);
    assert.equal(metrics.failedCases, 1);
    assert.equal(metrics.skippedCases, 1);
    assert.equal(metrics.passRate, 66.7);
    assert.equal(metrics.avgScore, 80);
    assert.equal(metrics.durationMs, 1230);
    assert.equal(metrics.promptTokens, 450);
    assert.equal(metrics.completionTokens, 210);
  });

  it("marks status PASSED when all executed cases pass", () => {
    const metrics = computeRunMetrics([
      {
        suiteId: "s1",
        suiteName: "Suite One",
        caseId: "c1",
        caseName: "Case 1",
        category: "deterministic",
        passed: true,
        skipped: false,
        score: 100,
        durationMs: 5,
        promptTokens: 0,
        completionTokens: 0,
        assertions: [],
      },
    ]);
    assert.equal(metrics.status, "PASSED");
    assert.equal(metrics.passRate, 100);
  });
});

describe("compareEvalRuns", () => {
  it("identifies regressions, improvements, and unchanged cases across runs", () => {
    const previous = {
      id: "run_prev",
      passRate: 66.7,
      avgScore: 76.7,
      results: [
        {
          suiteId: "s1",
          suiteName: "S1",
          caseId: "a",
          caseName: "Case A",
          passed: true,
          skipped: false,
          score: 100,
        },
        {
          suiteId: "s1",
          suiteName: "S1",
          caseId: "b",
          caseName: "Case B",
          passed: false,
          skipped: false,
          score: 40,
        },
        {
          suiteId: "s1",
          suiteName: "S1",
          caseId: "c",
          caseName: "Case C",
          passed: true,
          skipped: false,
          score: 90,
        },
      ],
    };

    const current = {
      passRate: 66.7,
      avgScore: 76.7,
      results: [
        {
          suiteId: "s1",
          suiteName: "S1",
          caseId: "a",
          caseName: "Case A",
          passed: false,
          skipped: false,
          score: 50,
        },
        {
          suiteId: "s1",
          suiteName: "S1",
          caseId: "b",
          caseName: "Case B",
          passed: true,
          skipped: false,
          score: 90,
        },
        {
          suiteId: "s1",
          suiteName: "S1",
          caseId: "c",
          caseName: "Case C",
          passed: true,
          skipped: false,
          score: 90,
        },
      ],
    };

    const diff = compareEvalRuns(current, previous);
    assert.equal(diff.previousRunId, "run_prev");
    assert.equal(diff.regressions.length, 1);
    assert.equal(diff.regressions[0].caseId, "a");
    assert.equal(diff.regressions[0].scoreDelta, -50);
    assert.equal(diff.improvements.length, 1);
    assert.equal(diff.improvements[0].caseId, "b");
    assert.equal(diff.improvements[0].scoreDelta, 50);
    assert.equal(diff.unchangedCount, 1);
  });
});

describe("formatEvalDuration", () => {
  it("formats milliseconds, seconds, and minutes cleanly", () => {
    assert.equal(formatEvalDuration(42), "42ms");
    assert.equal(formatEvalDuration(1460), "1.5s");
    assert.equal(formatEvalDuration(125000), "2m 05s");
  });
});
