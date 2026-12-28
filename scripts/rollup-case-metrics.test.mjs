import assert from "node:assert/strict";
import test from "node:test";

test("rollupMetricsFromDashboardCases sums visible case counts", async () => {
  const { rollupMetricsFromDashboardCases } = await import(
    "../src/lib/workspace/rollup-case-metrics.ts"
  );

  const cases = [
    {
      id: "a",
      title: "A",
      status: "active",
      courtType: "state",
      jurisdiction: "CA",
      updatedAt: new Date().toISOString(),
      counts: { facts: 2, evidence: 1, analyses: 0, drafts: 1 },
    },
    {
      id: "b",
      title: "B",
      status: "active",
      courtType: "state",
      jurisdiction: "CA",
      updatedAt: new Date().toISOString(),
      counts: { facts: 3, evidence: 0, analyses: 2, drafts: 0 },
    },
  ];

  const metrics = rollupMetricsFromDashboardCases(cases, 42);
  assert.equal(metrics.caseCount, 42);
  assert.equal(metrics.factCount, 5);
  assert.equal(metrics.evidenceCount, 1);
  assert.equal(metrics.analysisCount, 2);
  assert.equal(metrics.draftCount, 1);
});

test("rollupMetricsFromDashboardCases handles empty case window", async () => {
  const { rollupMetricsFromDashboardCases } = await import(
    "../src/lib/workspace/rollup-case-metrics.ts"
  );
  const metrics = rollupMetricsFromDashboardCases([], 0);
  assert.equal(metrics.caseCount, 0);
  assert.equal(metrics.factCount, 0);
  assert.equal(metrics.evidenceCount, 0);
  assert.equal(metrics.analysisCount, 0);
  assert.equal(metrics.draftCount, 0);
});

test("rollupMetricsFromDashboardCases uses org case total separate from window sums", async () => {
  const { rollupMetricsFromDashboardCases } = await import(
    "../src/lib/workspace/rollup-case-metrics.ts"
  );
  const cases = [
    {
      id: "a",
      title: "A",
      status: "active",
      courtType: "state",
      jurisdiction: "CA",
      updatedAt: new Date().toISOString(),
      counts: { facts: 10, evidence: 0, analyses: 0, drafts: 0 },
    },
  ];
  const metrics = rollupMetricsFromDashboardCases(cases, 200);
  assert.equal(metrics.caseCount, 200);
  assert.equal(metrics.factCount, 10);
});