import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionFromRequest } from "@/lib/auth/session-from-request";
import { isSuperAdminSession } from "@/lib/auth/super-admin";
import { isValidSuiteId } from "@/lib/evals/runner";
import { formatEvalDuration, isAdminRole } from "@/lib/evals/scoring";
import {
  executeAndPersistEvalRun,
  resolveEvalProviderForOrg,
} from "@/lib/evals/service";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const RunEvalBodySchema = z.object({
  mode: z.enum(["deterministic", "live", "all"]).default("deterministic"),
  suiteId: z.string().trim().min(1).max(100).optional().nullable(),
});

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isSuperAdminSession(session) && !isAdminRole(session.role)) {
    return NextResponse.json(
      { error: "Admin access required." },
      { status: 403 },
    );
  }

  let parsedBody: z.infer<typeof RunEvalBodySchema>;
  try {
    const raw = await req.json().catch(() => ({}));
    parsedBody = RunEvalBodySchema.parse(raw ?? {});
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof z.ZodError
            ? error.issues[0]?.message ?? "Invalid request body"
            : "Invalid request body",
      },
      { status: 400 },
    );
  }

  const suiteId = parsedBody.suiteId ?? null;
  if (suiteId && !isValidSuiteId(suiteId)) {
    return NextResponse.json(
      { error: `Unknown eval suite: ${suiteId}` },
      { status: 400 },
    );
  }

  if (parsedBody.mode === "live") {
    const resolved = await resolveEvalProviderForOrg(session.orgId);
    if (!resolved.configured) {
      return NextResponse.json(
        {
          error:
            "Live AI evals require a configured AI provider in Admin → API Keys & AI or server environment keys.",
        },
        { status: 400 },
      );
    }
  }

  try {
    const run = await executeAndPersistEvalRun({
      organizationId: session.orgId,
      userId: session.id,
      userEmail: session.email,
      source: "admin_ui",
      mode: parsedBody.mode,
      suiteId,
    });

    const lines = [
      `Lawstack Eval Run (${run.mode}${run.suiteFilter ? ` · ${run.suiteFilter}` : ""}) — ${run.status}`,
      ...run.results.map(
        (r) =>
          `${r.skipped ? "○" : r.passed ? "✓" : "✗"} [${r.suiteId}] ${r.caseName} — ${r.score}% (${formatEvalDuration(r.durationMs)})`,
      ),
      `Summary: ${run.passedCases}/${run.totalCases - run.skippedCases} passed (${run.passRate}%) · Avg score ${run.avgScore}%`,
    ];

    return NextResponse.json({
      ok: run.status === "PASSED",
      run,
      output: lines.join("\n"),
    });
  } catch (error) {
    console.error("POST /api/evals/run error:", error);
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : "Eval run failed",
      },
      { status: 500 },
    );
  }
}
