import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { isSuperAdminSession, SUPER_ADMIN_PATH } from "@/lib/auth/super-admin";
import { prisma } from "@/lib/prisma";
import { getEvalCatalog } from "@/lib/evals/runner";
import { roundScore } from "@/lib/evals/scoring";
import {
  getEvalRunDetailForOrg,
  resolveEvalProviderForOrg,
  serializeEvalRunListItem,
} from "@/lib/evals/service";
import type {
  SerializedEvalRunDetail,
  SerializedEvalRunListItem,
} from "@/lib/evals/types";
import { AdminEvalsDashboardLazy } from "@/components/admin/evals-dashboard-lazy";

export const metadata: Metadata = {
  title: "Evals — Admin — Lawstack",
  description:
    "Run and inspect deterministic and live AI evaluation suites for Lawstack.",
};

export const dynamic = "force-dynamic";

export default async function AdminEvalsPage({
  searchParams,
}: {
  searchParams: Promise<{ run?: string }>;
}) {
  const session = await getSession();
  if (!session) {
    redirect(`/login?redirect=${encodeURIComponent(`${SUPER_ADMIN_PATH}/evals`)}`);
  }
  if (!isSuperAdminSession(session)) {
    redirect("/dashboard");
  }

  const { run: requestedRunId } = await searchParams;
  const catalog = getEvalCatalog();
  const resolvedProvider = await resolveEvalProviderForOrg(session.orgId);

  let runs: SerializedEvalRunListItem[] = [];
  let selectedRun: SerializedEvalRunDetail | null = null;
  let totalRuns = 0;
  let dbWarning: string | null = null;

  try {
    const detailPromise =
      requestedRunId &&
      typeof requestedRunId === "string" &&
      requestedRunId.length > 0
        ? getEvalRunDetailForOrg(session.orgId, requestedRunId)
        : Promise.resolve(null);

    const [rawRuns, count, requestedDetail] = await Promise.all([
      prisma.evalRun.findMany({
        where: { organizationId: session.orgId },
        orderBy: { createdAt: "desc" },
        take: 30,
        select: {
          id: true,
          source: true,
          mode: true,
          status: true,
          suiteFilter: true,
          provider: true,
          model: true,
          triggeredByEmail: true,
          totalCases: true,
          passedCases: true,
          failedCases: true,
          skippedCases: true,
          passRate: true,
          avgScore: true,
          durationMs: true,
          promptTokens: true,
          completionTokens: true,
          summary: true,
          errorMessage: true,
          startedAt: true,
          completedAt: true,
          createdAt: true,
        },
      }),
      prisma.evalRun.count({ where: { organizationId: session.orgId } }),
      detailPromise,
    ]);

    runs = rawRuns.map(serializeEvalRunListItem);
    totalRuns = count;

    const targetRunId =
      requestedRunId && runs.some((r) => r.id === requestedRunId)
        ? requestedRunId
        : (runs[0]?.id ?? null);

    if (requestedDetail) {
      selectedRun = requestedDetail;
    } else if (targetRunId) {
      selectedRun = await getEvalRunDetailForOrg(session.orgId, targetRunId);
    }
  } catch (error) {
    console.error("AdminEvalsPage load error:", error);
    dbWarning =
      "Eval storage tables are not yet initialized in this database. Run Prisma/Supabase migrations to persist run history.";
  }

  const completedRuns = runs.filter(
    (r) => r.status === "PASSED" || r.status === "FAILED",
  );
  const rollingPassRate =
    completedRuns.length > 0
      ? roundScore(
          completedRuns.reduce((sum, r) => sum + r.passRate, 0) /
            completedRuns.length,
        )
      : null;

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-8">
      <AdminEvalsDashboardLazy
        initialCatalog={catalog}
        initialRuns={runs}
        initialSelectedRun={selectedRun}
        initialTotalRuns={totalRuns}
        initialRollingPassRate={rollingPassRate}
        aiProvider={{
          configured: resolvedProvider.configured,
          provider: resolvedProvider.providerName,
          model: resolvedProvider.modelName,
        }}
        dbWarning={dbWarning}
      />
    </div>
  );
}
