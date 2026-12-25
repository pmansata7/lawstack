import type { IAiProvider } from "@/lib/ai/provider";
import {
  DETERMINISTIC_EVAL_SUITES,
  runDeterministicCase,
} from "@/lib/evals/suites/deterministic";
import {
  LIVE_AI_EVAL_SUITES,
  runLiveAiCase,
} from "@/lib/evals/suites/live-ai";
import { computeRunMetrics } from "@/lib/evals/scoring";
import type {
  EvalCaseOutcome,
  EvalMode,
  EvalRunReport,
  EvalSuiteCatalogItem,
} from "@/lib/evals/types";

export function getEvalCatalog(): EvalSuiteCatalogItem[] {
  const deterministic: EvalSuiteCatalogItem[] = DETERMINISTIC_EVAL_SUITES.map(
    (s) => ({
      id: s.id,
      name: s.name,
      description: s.description,
      category: s.category,
      tags: s.tags,
      caseCount: s.cases.length,
      cases: s.cases.map((c) => ({
        id: c.id,
        suiteId: s.id,
        name: c.name,
        description: c.description,
        category: "deterministic",
        tags: c.tags,
      })),
    }),
  );

  const live: EvalSuiteCatalogItem[] = LIVE_AI_EVAL_SUITES.map((s) => ({
    id: s.id,
    name: s.name,
    description: s.description,
    category: s.category,
    tags: s.tags,
    caseCount: s.cases.length,
    cases: s.cases.map((c) => ({
      id: c.id,
      suiteId: s.id,
      name: c.name,
      description: c.description,
      category: "live_ai",
      tags: c.tags,
    })),
  }));

  return [...deterministic, ...live];
}

export function isValidSuiteId(suiteId: string): boolean {
  return getEvalCatalog().some((s) => s.id === suiteId);
}

export interface RunEvalsOptions {
  mode: EvalMode;
  suiteId?: string | null;
  provider?: IAiProvider | null;
  providerName?: string | null;
  modelName?: string | null;
}

export async function runEvals(options: RunEvalsOptions): Promise<EvalRunReport> {
  const { mode, suiteId = null, provider = null } = options;
  const results: EvalCaseOutcome[] = [];

  const includeDeterministic = mode === "deterministic" || mode === "all";
  const includeLive = mode === "live" || mode === "all";

  if (includeDeterministic) {
    const suites = suiteId
      ? DETERMINISTIC_EVAL_SUITES.filter((s) => s.id === suiteId)
      : DETERMINISTIC_EVAL_SUITES;

    for (const suite of suites) {
      for (const evalCase of suite.cases) {
        const outcome = await runDeterministicCase(suite, evalCase);
        results.push(outcome);
      }
    }
  }

  if (includeLive) {
    const suites = suiteId
      ? LIVE_AI_EVAL_SUITES.filter((s) => s.id === suiteId)
      : LIVE_AI_EVAL_SUITES;

    for (const suite of suites) {
      for (const evalCase of suite.cases) {
        const outcome = await runLiveAiCase(
          suite,
          evalCase,
          provider,
          provider
            ? undefined
            : "AI provider not configured for this organization or server environment.",
        );
        results.push(outcome);
      }
    }
  }

  const metrics = computeRunMetrics(results);

  return {
    mode,
    status: metrics.status,
    provider: includeLive ? (options.providerName ?? provider?.name ?? null) : null,
    model: includeLive ? (options.modelName ?? null) : null,
    suiteFilter: suiteId,
    totalCases: metrics.totalCases,
    passedCases: metrics.passedCases,
    failedCases: metrics.failedCases,
    skippedCases: metrics.skippedCases,
    passRate: metrics.passRate,
    avgScore: metrics.avgScore,
    durationMs: metrics.durationMs,
    promptTokens: metrics.promptTokens,
    completionTokens: metrics.completionTokens,
    suites: metrics.suites,
    results,
  };
}
