import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  DASHBOARD_HOME_CASES_LIMIT,
  MATTERS_DIRECTORY_CASES_LIMIT,
  MAX_ORG_CASES_LIST,
  parseCasesListTake,
} from "../src/lib/cases/case-list-limits.ts";
import { FACTS_SECONDARY_LIST_LIMIT } from "../src/lib/cases/facts-list-limits.ts";

describe("MAX_ORG_CASES_LIST", () => {
  it("is a positive safety cap for matter list queries", () => {
    assert.equal(typeof MAX_ORG_CASES_LIST, "number");
    assert.ok(MAX_ORG_CASES_LIST >= 100);
    assert.ok(MAX_ORG_CASES_LIST <= 10_000);
  });
});

describe("DASHBOARD_HOME_CASES_LIMIT", () => {
  it("is a small cap for workspace home recent matters", () => {
    assert.equal(typeof DASHBOARD_HOME_CASES_LIMIT, "number");
    assert.ok(DASHBOARD_HOME_CASES_LIMIT >= 6);
    assert.ok(DASHBOARD_HOME_CASES_LIMIT <= MAX_ORG_CASES_LIST);
  });
});

describe("matters directory SSR", () => {
  it("defers matter list load to workspace matters API", async () => {
    const { readFileSync } = await import("node:fs");
    const page = readFileSync(
      new URL(
        "../src/app/(workspace)/dashboard/cases/page.tsx",
        import.meta.url,
      ),
      "utf8",
    );
    assert.doesNotMatch(page, /getAccessibleCaseCount\(session\)/);
    assert.match(page, /MattersDirectoryView/);
    const api = readFileSync(
      new URL("../src/app/api/workspace/matters/route.ts", import.meta.url),
      "utf8",
    );
    assert.match(api, /buildWorkspaceCaseListPayload/);
    assert.match(api, /getWorkspaceMattersDirectoryRows/);
    const helper = readFileSync(
      new URL(
        "../src/lib/workspace/workspace-case-list-response.ts",
        import.meta.url,
      ),
      "utf8",
    );
    assert.match(helper, /getAccessibleCaseCount/);
    const homeCases = readFileSync(
      new URL("../src/lib/workspace/workspace-home-cases.ts", import.meta.url),
      "utf8",
    );
    assert.match(homeCases, /MATTERS_DIRECTORY_CASES_LIMIT/);
  });
});

describe("MATTERS_DIRECTORY_CASES_LIMIT", () => {
  it("bounds SSR for the matters directory below the API cap", () => {
    assert.equal(typeof MATTERS_DIRECTORY_CASES_LIMIT, "number");
    assert.ok(MATTERS_DIRECTORY_CASES_LIMIT >= 25);
    assert.ok(MATTERS_DIRECTORY_CASES_LIMIT <= MAX_ORG_CASES_LIST);
  });
});

describe("parseCasesListTake", () => {
  it("defaults invalid or missing limit to directory cap", () => {
    assert.equal(parseCasesListTake(null), MATTERS_DIRECTORY_CASES_LIMIT);
    assert.equal(parseCasesListTake(""), MATTERS_DIRECTORY_CASES_LIMIT);
    assert.equal(parseCasesListTake("0"), MATTERS_DIRECTORY_CASES_LIMIT);
    assert.equal(parseCasesListTake("-5"), MATTERS_DIRECTORY_CASES_LIMIT);
    assert.equal(parseCasesListTake("nope"), MATTERS_DIRECTORY_CASES_LIMIT);
  });

  it("floors positive limit and caps at MAX_ORG_CASES_LIST", () => {
    assert.equal(parseCasesListTake("25"), 25);
    assert.equal(parseCasesListTake("99.9"), 99);
    assert.equal(parseCasesListTake(String(MAX_ORG_CASES_LIST)), MAX_ORG_CASES_LIST);
    assert.equal(
      parseCasesListTake(String(MAX_ORG_CASES_LIST + 500)),
      MAX_ORG_CASES_LIST,
    );
  });
});

describe("FACTS_SECONDARY_LIST_LIMIT", () => {
  it("caps deferred facts-secondary list payloads", () => {
    assert.equal(typeof FACTS_SECONDARY_LIST_LIMIT, "number");
    assert.ok(FACTS_SECONDARY_LIST_LIMIT >= 50);
    assert.ok(FACTS_SECONDARY_LIST_LIMIT <= 5_000);
  });
});

describe("FACTS_PAGE limits", () => {
  it("bounds SSR and client fetch windows", async () => {
    const {
      FACTS_PAGE_EVIDENCE_LIMIT,
      FACTS_PAGE_FACTS_LIMIT,
      FACTS_PRIMARY_FETCH_LIMIT,
    } = await import("../src/lib/cases/facts-list-limits.ts");
    assert.ok(FACTS_PAGE_FACTS_LIMIT >= 50);
    assert.ok(FACTS_PAGE_EVIDENCE_LIMIT >= 50);
    assert.ok(FACTS_PRIMARY_FETCH_LIMIT >= FACTS_PAGE_FACTS_LIMIT);
  });
});