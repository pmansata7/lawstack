import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  PRODUCT_CAPABILITIES,
  WORKFLOW_STAGES,
  aggregateWorkspaceMetrics,
  formatCaseStatusLabel,
  formatCourtTypeLabel,
  formatOrgTypeLabel,
  formatRoleLabel,
  getCaseResumeHref,
  getCaseResumeSegment,
  getOrgOrientationCopy,
  getStageHref,
  isExampleMatterTitle,
  pickPrimaryCase,
} from "../src/lib/workspace/product-guide.ts";

describe("WORKFLOW_STAGES", () => {
  it("defines the five litigation stops in order", () => {
    assert.deepEqual(
      WORKFLOW_STAGES.map((s) => s.id),
      ["setup", "facts", "analysis", "draft", "review"],
    );
    assert.deepEqual(
      WORKFLOW_STAGES.map((s) => s.number),
      ["01", "02", "03", "04", "05"],
    );
  });

  it("includes non-empty inputs, outputs, and rail summaries for every stage", () => {
    for (const stage of WORKFLOW_STAGES) {
      assert.ok(stage.railSummary.length > 10);
      assert.ok(stage.description.length > 20);
      assert.ok(stage.inputs.length > 5);
      assert.ok(stage.outputs.length > 5);
    }
  });
});

describe("PRODUCT_CAPABILITIES & sample matter helpers", () => {
  it("links only to valid workspace routes", () => {
    for (const cap of PRODUCT_CAPABILITIES) {
      assert.ok(cap.href.startsWith("/"));
    }
  });

  it("detects legacy (Example) matter titles", () => {
    assert.equal(isExampleMatterTitle("Smith v. Acme Corp. (Example)"), true);
    assert.equal(isExampleMatterTitle("Some Case (example)  "), true);
    assert.equal(
      isExampleMatterTitle("Mansata v. Samsung Electronics America, Inc."),
      false,
    );
    assert.equal(isExampleMatterTitle(null), false);
    assert.equal(isExampleMatterTitle(""), false);
  });

  it("prefers real matters over leftover example matters when picking primary case", () => {
    const sample = { id: "sample", title: "Smith v. Acme Corp. (Example)" };
    const real = {
      id: "real",
      title: "Mansata v. Samsung Electronics America, Inc.",
    };

    assert.equal(pickPrimaryCase([sample, real])?.id, "real");
    assert.equal(pickPrimaryCase([real, sample])?.id, "real");
    assert.equal(pickPrimaryCase([sample])?.id, "sample");
    assert.equal(pickPrimaryCase([]), null);
  });
});

describe("route helpers", () => {
  it("maps case statuses to the right active workflow stop", () => {
    assert.equal(getCaseResumeSegment("SETUP"), "setup");
    assert.equal(getCaseResumeSegment("FACTS"), "facts");
    assert.equal(getCaseResumeSegment("ANALYSIS"), "analysis");
    assert.equal(getCaseResumeSegment("DRAFTING"), "draft");
    assert.equal(getCaseResumeSegment("REVIEW"), "review");
    assert.equal(getCaseResumeSegment("FILED"), "review");
    assert.equal(
      getCaseResumeHref("case_123", "ANALYSIS"),
      "/cases/case_123/analysis",
    );
  });

  it("falls back to new matter route when no latest case exists", () => {
    assert.equal(getStageHref("analysis", null), "/dashboard/cases/new");
    assert.equal(getStageHref("draft", "case_9"), "/cases/case_9/draft");
  });
});

describe("formatters and orientation copy", () => {
  it("formats organization types, roles, courts, and statuses", () => {
    assert.equal(formatOrgTypeLabel("LAW_FIRM"), "Law Firm");
    assert.equal(formatOrgTypeLabel("IN_HOUSE"), "In-House Legal");
    assert.equal(formatOrgTypeLabel("COURT"), "Court");
    assert.equal(formatRoleLabel("PARALEGAL"), "Paralegal");
    assert.equal(formatCourtTypeLabel("SMALL_CLAIMS"), "Small Claims");
    assert.equal(formatCaseStatusLabel("DRAFTING"), "Drafting");
  });

  it("tailors orientation copy per organization type", () => {
    const firm = getOrgOrientationCopy("LAW_FIRM");
    const inHouse = getOrgOrientationCopy("IN_HOUSE");
    const court = getOrgOrientationCopy("COURT");
    assert.notEqual(firm.headlineEmpty, court.headlineEmpty);
    assert.notEqual(inHouse.headlineEmpty, firm.headlineEmpty);
    assert.ok(court.railBlurb.length > 15);
  });
});

describe("aggregateWorkspaceMetrics", () => {
  it("aggregates counts across all workspace matters", () => {
    const totals = aggregateWorkspaceMetrics([
      {
        id: "1",
        title: "A v. B",
        status: "FACTS",
        courtType: "FEDERAL",
        jurisdiction: "federal-northern-district-ca",
        updatedAt: "2026-01-01T00:00:00.000Z",
        counts: { facts: 5, evidence: 4, analyses: 1, drafts: 0 },
      },
      {
        id: "2",
        title: "C v. D",
        status: "DRAFTING",
        courtType: "STATE",
        jurisdiction: "ca-state",
        updatedAt: "2026-01-02T00:00:00.000Z",
        counts: { facts: 3, evidence: 2, analyses: 2, drafts: 1 },
      },
    ]);

    assert.deepEqual(totals, {
      caseCount: 2,
      factCount: 8,
      evidenceCount: 6,
      analysisCount: 3,
      draftCount: 1,
    });
  });
});
