export type EvalCategory = "deterministic" | "live_ai";

export type EvalMode = "deterministic" | "live" | "all";

export type EvalRunStatus = "RUNNING" | "PASSED" | "FAILED" | "ERROR";

export interface EvalAssertion {
  name: string;
  pass: boolean;
  weight: number;
  expected?: string;
  actual?: string;
  detail?: string;
}

export interface EvalCaseOutcome {
  suiteId: string;
  suiteName: string;
  caseId: string;
  caseName: string;
  category: EvalCategory;
  passed: boolean;
  skipped: boolean;
  score: number;
  durationMs: number;
  promptTokens: number;
  completionTokens: number;
  assertions: EvalAssertion[];
  input?: Record<string, unknown>;
  output?: Record<string, unknown>;
  error?: string;
}

export interface EvalSuiteSummary {
  suiteId: string;
  suiteName: string;
  category: EvalCategory;
  total: number;
  passed: number;
  failed: number;
  skipped: number;
  passRate: number;
  avgScore: number;
  durationMs: number;
}

export interface EvalRunReport {
  mode: EvalMode;
  status: Exclude<EvalRunStatus, "RUNNING">;
  provider: string | null;
  model: string | null;
  suiteFilter: string | null;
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
  results: EvalCaseOutcome[];
}

export interface EvalCaseCatalogItem {
  id: string;
  suiteId: string;
  name: string;
  description: string;
  category: EvalCategory;
  tags: string[];
}

export interface EvalSuiteCatalogItem {
  id: string;
  name: string;
  description: string;
  category: EvalCategory;
  tags: string[];
  caseCount: number;
  cases: EvalCaseCatalogItem[];
}

export interface EvalCaseComparisonItem {
  suiteId: string;
  suiteName: string;
  caseId: string;
  caseName: string;
  previousPassed: boolean;
  currentPassed: boolean;
  previousScore: number;
  currentScore: number;
  scoreDelta: number;
}

export interface EvalRegressionDiff {
  previousRunId: string;
  passRateDelta: number;
  avgScoreDelta: number;
  regressions: EvalCaseComparisonItem[];
  improvements: EvalCaseComparisonItem[];
  unchangedCount: number;
}

export interface SerializedEvalRunListItem {
  id: string;
  source: string;
  mode: string;
  status: EvalRunStatus;
  suiteFilter: string | null;
  provider: string | null;
  model: string | null;
  triggeredByEmail: string | null;
  totalCases: number;
  passedCases: number;
  failedCases: number;
  skippedCases: number;
  passRate: number;
  avgScore: number;
  durationMs: number;
  promptTokens: number;
  completionTokens: number;
  summary: EvalSuiteSummary[] | null;
  errorMessage: string | null;
  startedAt: string;
  completedAt: string | null;
  createdAt: string;
}

export interface SerializedEvalRunDetail extends SerializedEvalRunListItem {
  results: Array<EvalCaseOutcome & { id: string }>;
  comparison: EvalRegressionDiff | null;
}
