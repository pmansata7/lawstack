import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  createAiProvider,
  defaultModelForProvider,
  getProviderFromEnv,
  type AiProvider,
  type IAiProvider,
} from "@/lib/ai/provider";
import { logAnalyticsEvent } from "@/lib/analytics/log-event";
import { runEvals } from "@/lib/evals/runner";
import { compareEvalRuns } from "@/lib/evals/scoring";
import type {
  EvalAssertion,
  EvalCaseOutcome,
  EvalMode,
  EvalRunStatus,
  EvalSuiteSummary,
  SerializedEvalRunDetail,
  SerializedEvalRunListItem,
} from "@/lib/evals/types";

export interface ResolvedEvalProvider {
  provider: IAiProvider | null;
  providerName: string | null;
  modelName: string | null;
  configured: boolean;
}

function hasEnvCredentialsFor(provider: AiProvider): boolean {
  switch (provider) {
    case "openrouter":
      return Boolean(process.env.OPENROUTER_API_KEY);
    case "anthropic":
      return Boolean(process.env.ANTHROPIC_API_KEY);
    case "bedrock":
      return Boolean(
        process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY,
      );
    case "openai":
    default:
      return Boolean(process.env.OPENAI_API_KEY);
  }
}

export async function resolveEvalProviderForOrg(
  organizationId: string,
): Promise<ResolvedEvalProvider> {
  const aiSetting = await prisma.aiSetting.findUnique({
    where: { organizationId },
  });

  if (aiSetting?.apiKey && aiSetting.provider) {
    const providerKey = aiSetting.provider as AiProvider;
    const modelName =
      aiSetting.analysisModel ??
      aiSetting.model ??
      defaultModelForProvider(providerKey);
    return {
      provider: createAiProvider(providerKey, aiSetting.apiKey, modelName),
      providerName: providerKey,
      modelName,
      configured: true,
    };
  }

  const envProvider = (process.env.AI_PROVIDER ?? "openai") as AiProvider;
  if (hasEnvCredentialsFor(envProvider)) {
    const modelName =
      process.env.AI_MODEL ?? defaultModelForProvider(envProvider);
    return {
      provider: getProviderFromEnv(),
      providerName: envProvider,
      modelName,
      configured: true,
    };
  }

  return {
    provider: null,
    providerName: null,
    modelName: null,
    configured: false,
  };
}

export function serializeEvalRunListItem(run: {
  id: string;
  source: string;
  mode: string;
  status: string;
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
  summary: unknown;
  errorMessage: string | null;
  startedAt: Date;
  completedAt: Date | null;
  createdAt: Date;
}): SerializedEvalRunListItem {
  return {
    id: run.id,
    source: run.source,
    mode: run.mode,
    status: run.status as EvalRunStatus,
    suiteFilter: run.suiteFilter,
    provider: run.provider,
    model: run.model,
    triggeredByEmail: run.triggeredByEmail,
    totalCases: run.totalCases,
    passedCases: run.passedCases,
    failedCases: run.failedCases,
    skippedCases: run.skippedCases,
    passRate: run.passRate,
    avgScore: run.avgScore,
    durationMs: run.durationMs,
    promptTokens: run.promptTokens,
    completionTokens: run.completionTokens,
    summary: Array.isArray(run.summary)
      ? (run.summary as EvalSuiteSummary[])
      : null,
    errorMessage: run.errorMessage,
    startedAt: run.startedAt.toISOString(),
    completedAt: run.completedAt ? run.completedAt.toISOString() : null,
    createdAt: run.createdAt.toISOString(),
  };
}

export async function getEvalRunDetailForOrg(
  organizationId: string,
  runId: string,
): Promise<SerializedEvalRunDetail | null> {
  const run = await prisma.evalRun.findFirst({
    where: { id: runId, organizationId },
    include: {
      results: {
        orderBy: [{ suiteId: "asc" }, { createdAt: "asc" }],
      },
    },
  });

  if (!run) return null;

  const previous = await prisma.evalRun.findFirst({
    where: {
      organizationId,
      id: { not: run.id },
      createdAt: { lt: run.createdAt },
      status: { in: ["PASSED", "FAILED"] },
    },
    orderBy: { createdAt: "desc" },
    include: {
      results: {
        select: {
          suiteId: true,
          suiteName: true,
          caseId: true,
          caseName: true,
          passed: true,
          skipped: true,
          score: true,
        },
      },
    },
  });

  const mappedResults: Array<EvalCaseOutcome & { id: string }> = run.results.map(
    (r) => ({
      id: r.id,
      suiteId: r.suiteId,
      suiteName: r.suiteName,
      caseId: r.caseId,
      caseName: r.caseName,
      category: (r.category === "live_ai" ? "live_ai" : "deterministic") as
        | "deterministic"
        | "live_ai",
      passed: r.passed,
      skipped: r.skipped,
      score: r.score,
      durationMs: r.durationMs,
      promptTokens: r.promptTokens,
      completionTokens: r.completionTokens,
      assertions: Array.isArray(r.assertions)
        ? (r.assertions as unknown as EvalAssertion[])
        : [],
      input: (r.input as Record<string, unknown> | null) ?? undefined,
      output: (r.output as Record<string, unknown> | null) ?? undefined,
      error: r.error ?? undefined,
    }),
  );

  const comparison = previous
    ? compareEvalRuns(
        {
          passRate: run.passRate,
          avgScore: run.avgScore,
          results: mappedResults,
        },
        {
          id: previous.id,
          passRate: previous.passRate,
          avgScore: previous.avgScore,
          results: previous.results,
        },
      )
    : null;

  return {
    ...serializeEvalRunListItem(run),
    results: mappedResults,
    comparison,
  };
}

export async function executeAndPersistEvalRun(input: {
  organizationId: string;
  userId?: string | null;
  userEmail?: string | null;
  source?: "admin_ui" | "cli" | "api" | "ci";
  mode: EvalMode;
  suiteId?: string | null;
}): Promise<SerializedEvalRunDetail> {
  const {
    organizationId,
    userId = null,
    userEmail = null,
    source = "admin_ui",
    mode,
    suiteId = null,
  } = input;

  const needsLive = mode === "live" || mode === "all";
  const resolvedProvider = needsLive
    ? await resolveEvalProviderForOrg(organizationId)
    : {
        provider: null,
        providerName: null,
        modelName: null,
        configured: false,
      };

  const startedAt = new Date();
  const createdRun = await prisma.evalRun.create({
    data: {
      organizationId,
      triggeredByUserId: userId,
      triggeredByEmail: userEmail,
      source,
      mode,
      status: "RUNNING",
      suiteFilter: suiteId,
      provider: resolvedProvider.providerName,
      model: resolvedProvider.modelName,
      startedAt,
    },
  });

  try {
    const report = await runEvals({
      mode,
      suiteId,
      provider: resolvedProvider.provider,
      providerName: resolvedProvider.providerName,
      modelName: resolvedProvider.modelName,
    });

    await prisma.$transaction([
      prisma.evalCaseResult.createMany({
        data: report.results.map((r) => ({
          evalRunId: createdRun.id,
          suiteId: r.suiteId,
          suiteName: r.suiteName,
          caseId: r.caseId,
          caseName: r.caseName,
          category: r.category,
          passed: r.passed,
          skipped: r.skipped,
          score: r.score,
          durationMs: r.durationMs,
          promptTokens: r.promptTokens,
          completionTokens: r.completionTokens,
          assertions: r.assertions as unknown as Prisma.InputJsonValue,
          input: (r.input ?? undefined) as Prisma.InputJsonValue | undefined,
          output: (r.output ?? undefined) as Prisma.InputJsonValue | undefined,
          error: r.error ?? null,
        })),
      }),
      prisma.evalRun.update({
        where: { id: createdRun.id },
        data: {
          status: report.status,
          provider: report.provider,
          model: report.model,
          totalCases: report.totalCases,
          passedCases: report.passedCases,
          failedCases: report.failedCases,
          skippedCases: report.skippedCases,
          passRate: report.passRate,
          avgScore: report.avgScore,
          durationMs: report.durationMs,
          promptTokens: report.promptTokens,
          completionTokens: report.completionTokens,
          summary: report.suites as unknown as Prisma.InputJsonValue,
          completedAt: new Date(),
        },
      }),
    ]);

    if (userId) {
      await logAnalyticsEvent(organizationId, userId, "eval.run", {
        evalRunId: createdRun.id,
        mode,
        suiteFilter: suiteId,
        status: report.status,
        passRate: report.passRate,
        avgScore: report.avgScore,
        totalCases: report.totalCases,
      });
    }

    const detail = await getEvalRunDetailForOrg(organizationId, createdRun.id);
    if (!detail) {
      throw new Error("Failed to load persisted eval run.");
    }
    return detail;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await prisma.evalRun.update({
      where: { id: createdRun.id },
      data: {
        status: "ERROR",
        errorMessage: message,
        completedAt: new Date(),
      },
    });
    throw error;
  }
}
