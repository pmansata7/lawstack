import type {
  EvalAssertion,
  EvalCaseComparisonItem,
  EvalCaseOutcome,
  EvalRegressionDiff,
  EvalRunStatus,
  EvalSuiteSummary,
} from "./types.ts";

const ADMIN_ROLES = new Set(["OWNER", "ADMIN"]);

export function isAdminRole(role: string | null | undefined): boolean {
  if (!role) return false;
  return ADMIN_ROLES.has(role.toUpperCase());
}

export function roundScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 10) / 10;
}

export function computeAssertionScore(assertions: EvalAssertion[]): number {
  if (assertions.length === 0) return 0;
  let totalWeight = 0;
  let earnedWeight = 0;
  for (const a of assertions) {
    const w = Number.isFinite(a.weight) && a.weight > 0 ? a.weight : 1;
    totalWeight += w;
    if (a.pass) {
      earnedWeight += w;
    }
  }
  if (totalWeight <= 0) return 0;
  return roundScore((earnedWeight / totalWeight) * 100);
}

export function computeSuiteSummaries(
  results: EvalCaseOutcome[],
): EvalSuiteSummary[] {
  const bySuite = new Map<string, EvalCaseOutcome[]>();
  for (const r of results) {
    const list = bySuite.get(r.suiteId) ?? [];
    list.push(r);
    bySuite.set(r.suiteId, list);
  }

  const summaries: EvalSuiteSummary[] = [];
  for (const [suiteId, list] of bySuite.entries()) {
    const first = list[0];
    const skipped = list.filter((r) => r.skipped).length;
    const executed = list.filter((r) => !r.skipped);
    const passed = executed.filter((r) => r.passed).length;
    const failed = executed.filter((r) => !r.passed).length;
    const passRate =
      executed.length > 0 ? roundScore((passed / executed.length) * 100) : 0;
    const avgScore =
      executed.length > 0
        ? roundScore(
            executed.reduce((sum, r) => sum + r.score, 0) / executed.length,
          )
        : 0;
    const durationMs = list.reduce((sum, r) => sum + r.durationMs, 0);

    summaries.push({
      suiteId,
      suiteName: first.suiteName,
      category: first.category,
      total: list.length,
      passed,
      failed,
      skipped,
      passRate,
      avgScore,
      durationMs,
    });
  }

  return summaries;
}

export function computeRunMetrics(results: EvalCaseOutcome[]): {
  status: Exclude<EvalRunStatus, "RUNNING">;
  totalCases: number;
  passedCases: number;
  failedCases: number;
  skippedCases: number;
  passRate: number;
  avgScore: number;
  durationMs: number;
  promptTokens: number;
  completionTokens: number;
  suites: EvalSuiteSummary[];
} {
  const suites = computeSuiteSummaries(results);
  const skippedCases = results.filter((r) => r.skipped).length;
  const executed = results.filter((r) => !r.skipped);
  const passedCases = executed.filter((r) => r.passed).length;
  const failedCases = executed.filter((r) => !r.passed).length;
  const passRate =
    executed.length > 0 ? roundScore((passedCases / executed.length) * 100) : 0;
  const avgScore =
    executed.length > 0
      ? roundScore(
          executed.reduce((sum, r) => sum + r.score, 0) / executed.length,
        )
      : 0;
  const durationMs = results.reduce((sum, r) => sum + r.durationMs, 0);
  const promptTokens = results.reduce((sum, r) => sum + r.promptTokens, 0);
  const completionTokens = results.reduce(
    (sum, r) => sum + r.completionTokens,
    0,
  );

  const hasFatalError = executed.some((r) => !r.passed && Boolean(r.error));
  const status: Exclude<EvalRunStatus, "RUNNING"> =
    failedCases === 0 ? "PASSED" : hasFatalError && passedCases === 0 ? "ERROR" : "FAILED";

  return {
    status,
    totalCases: results.length,
    passedCases,
    failedCases,
    skippedCases,
    passRate,
    avgScore,
    durationMs,
    promptTokens,
    completionTokens,
    suites,
  };
}

export function compareEvalRuns(
  current: {
    passRate: number;
    avgScore: number;
    results: Array<
      Pick<
        EvalCaseOutcome,
        "suiteId" | "suiteName" | "caseId" | "caseName" | "passed" | "skipped" | "score"
      >
    >;
  },
  previous: {
    id: string;
    passRate: number;
    avgScore: number;
    results: Array<
      Pick<
        EvalCaseOutcome,
        "suiteId" | "suiteName" | "caseId" | "caseName" | "passed" | "skipped" | "score"
      >
    >;
  },
): EvalRegressionDiff {
  const prevByKey = new Map(
    previous.results
      .filter((r) => !r.skipped)
      .map((r) => [`${r.suiteId}::${r.caseId}`, r]),
  );

  const regressions: EvalCaseComparisonItem[] = [];
  const improvements: EvalCaseComparisonItem[] = [];
  let unchangedCount = 0;

  for (const curr of current.results) {
    if (curr.skipped) continue;
    const prev = prevByKey.get(`${curr.suiteId}::${curr.caseId}`);
    if (!prev) continue;

    const scoreDelta = roundScore(curr.score - prev.score);
    const item: EvalCaseComparisonItem = {
      suiteId: curr.suiteId,
      suiteName: curr.suiteName,
      caseId: curr.caseId,
      caseName: curr.caseName,
      previousPassed: prev.passed,
      currentPassed: curr.passed,
      previousScore: prev.score,
      currentScore: curr.score,
      scoreDelta,
    };

    if (prev.passed && !curr.passed) {
      regressions.push(item);
    } else if (!prev.passed && curr.passed) {
      improvements.push(item);
    } else if (scoreDelta <= -10) {
      regressions.push(item);
    } else if (scoreDelta >= 10) {
      improvements.push(item);
    } else {
      unchangedCount += 1;
    }
  }

  return {
    previousRunId: previous.id,
    passRateDelta: roundScore(current.passRate - previous.passRate),
    avgScoreDelta: roundScore(current.avgScore - previous.avgScore),
    regressions,
    improvements,
    unchangedCount,
  };
}

export function formatEvalDuration(durationMs: number): string {
  if (!Number.isFinite(durationMs) || durationMs < 0) return "0ms";
  if (durationMs < 1000) return `${Math.round(durationMs)}ms`;
  const seconds = durationMs / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const mins = Math.floor(seconds / 60);
  const remSeconds = Math.round(seconds % 60);
  return `${mins}m ${String(remSeconds).padStart(2, "0")}s`;
}
