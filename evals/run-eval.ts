/**
 * Lawstack Evaluation Harness CLI
 * Run with:
 *   npm run eval
 *   npx tsx evals/run-eval.ts --mode=deterministic|live|all [--suite=<suiteId>] [--json]
 *
 * Does not call live AI unless --mode=live / --mode=all or EVAL_LIVE=1 is set.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { getPlatformDefaultProvider } from "../src/lib/ai/provider-config";
import { getProviderFromEnv } from "../src/lib/ai/provider";
import { getEvalCatalog, isValidSuiteId, runEvals } from "../src/lib/evals/runner";
import { formatEvalDuration } from "../src/lib/evals/scoring";
import type { EvalMode } from "../src/lib/evals/types";

function parseArgs(argv: string[]) {
  let mode: EvalMode = process.env.EVAL_LIVE === "1" ? "all" : "deterministic";
  let suiteId: string | null = null;
  let jsonOutput = false;

  for (const arg of argv) {
    if (arg.startsWith("--mode=")) {
      const value = arg.slice("--mode=".length);
      if (value === "deterministic" || value === "live" || value === "all") {
        mode = value;
      }
    } else if (arg.startsWith("--suite=")) {
      suiteId = arg.slice("--suite=".length) || null;
    } else if (arg === "--json") {
      jsonOutput = true;
    }
  }

  return { mode, suiteId, jsonOutput };
}

function verifyLegacySmokeFixtureExists() {
  const path = join(process.cwd(), "evals/fixtures/smoke-case.json");
  const fixture = JSON.parse(readFileSync(path, "utf8")) as {
    title?: string;
    jurisdiction?: string;
  };
  if (!fixture.title || !fixture.jurisdiction) {
    throw new Error("evals/fixtures/smoke-case.json is missing required fields");
  }
}

async function main() {
  verifyLegacySmokeFixtureExists();

  const { mode, suiteId, jsonOutput } = parseArgs(process.argv.slice(2));

  if (suiteId && !isValidSuiteId(suiteId)) {
    const valid = getEvalCatalog()
      .map((s) => s.id)
      .join(", ");
    console.error(`Unknown suite "${suiteId}". Valid suites: ${valid}`);
    process.exit(1);
  }

  const wantsLive = mode === "live" || mode === "all";
  const provider = wantsLive ? getProviderFromEnv() : null;

  const report = await runEvals({
    mode,
    suiteId,
    provider,
    providerName: wantsLive ? getPlatformDefaultProvider() : null,
    modelName: wantsLive ? (process.env.AI_MODEL ?? null) : null,
  });

  if (jsonOutput) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(
      `\nLawstack Eval Harness — mode=${report.mode}${suiteId ? ` suite=${suiteId}` : ""}`,
    );
    console.log("─".repeat(64));

    for (const suite of report.suites) {
      const icon = suite.failed === 0 ? "✓" : "✗";
      console.log(
        `${icon} ${suite.suiteName} [${suite.suiteId}] — ${suite.passed}/${suite.total - suite.skipped} passed (${suite.avgScore}% avg, ${formatEvalDuration(suite.durationMs)})`,
      );
      for (const r of report.results.filter((x) => x.suiteId === suite.suiteId)) {
        const badge = r.skipped ? "○" : r.passed ? "  ✓" : "  ✗";
        console.log(
          `${badge} ${r.caseName} — score ${r.score}% (${formatEvalDuration(r.durationMs)})`,
        );
        if (!r.passed && !r.skipped) {
          for (const a of r.assertions.filter((item) => !item.pass)) {
            console.log(
              `      FAILED: ${a.name}${a.expected ? ` (expected: ${a.expected}, actual: ${a.actual ?? ""})` : ""}${a.detail ? ` — ${a.detail}` : ""}`,
            );
          }
          if (r.error) {
            console.log(`      ERROR: ${r.error}`);
          }
        }
      }
    }

    console.log("─".repeat(64));
    console.log(
      `Summary: ${report.status} | ${report.passedCases}/${report.totalCases - report.skippedCases} passed (${report.passRate}%) | Avg score: ${report.avgScore}% | Duration: ${formatEvalDuration(report.durationMs)}`,
    );
  }

  if (report.failedCases > 0) {
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
