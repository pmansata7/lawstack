import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth/session-from-request";
import { isSuperAdminSession } from "@/lib/auth/super-admin";
import { prisma } from "@/lib/prisma";
import { getEvalCatalog } from "@/lib/evals/runner";
import { roundScore } from "@/lib/evals/scoring";
import {
  getEvalRunDetailForOrg,
  resolveEvalProviderForOrg,
  serializeEvalRunListItem,
} from "@/lib/evals/service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isSuperAdminSession(session)) {
    return NextResponse.json(
      { error: "Platform super admin access required." },
      { status: 403 },
    );
  }

  try {
    const requestedRunId =
      new URL(req.url).searchParams.get("run")?.trim() || null;

    let requestedRunDetailPromise: Promise<
      Awaited<ReturnType<typeof getEvalRunDetailForOrg>>
    > = Promise.resolve(null);
    if (requestedRunId) {
      requestedRunDetailPromise = getEvalRunDetailForOrg(
        session.orgId,
        requestedRunId,
      );
    }

    const [runs, totalRuns, resolvedProvider, requestedRunDetail] =
      await Promise.all([
        prisma.evalRun.findMany({
          where: { organizationId: session.orgId },
          orderBy: { createdAt: "desc" },
          take: 30,
        }),
        prisma.evalRun.count({
          where: { organizationId: session.orgId },
        }),
        resolveEvalProviderForOrg(session.orgId),
        requestedRunDetailPromise,
      ]);

    const serializedRuns = runs.map(serializeEvalRunListItem);
    const targetRunId =
      serializedRuns[0]?.id && serializedRuns[0].id !== requestedRunId
        ? serializedRuns[0].id
        : null;

    let latestRun = requestedRunDetail;
    if (!latestRun && targetRunId) {
      latestRun = await getEvalRunDetailForOrg(session.orgId, targetRunId);
    }

    const completedRuns = serializedRuns.filter(
      (r) => r.status === "PASSED" || r.status === "FAILED",
    );
    const rollingPassRate =
      completedRuns.length > 0
        ? roundScore(
            completedRuns.reduce((sum, r) => sum + r.passRate, 0) /
              completedRuns.length,
          )
        : null;

    return NextResponse.json({
      catalog: getEvalCatalog(),
      aiProvider: {
        configured: resolvedProvider.configured,
        provider: resolvedProvider.providerName,
        model: resolvedProvider.modelName,
      },
      runs: serializedRuns,
      latestRun,
      metrics: {
        totalRuns,
        latestPassRate: latestRun?.passRate ?? null,
        latestAvgScore: latestRun?.avgScore ?? null,
        rollingPassRate,
        lastRunAt: latestRun?.createdAt ?? null,
      },
    });
  } catch (error) {
    console.error("GET /api/evals error:", error);
    return NextResponse.json(
      { error: "Failed to load evaluation runs." },
      { status: 500 },
    );
  }
}
