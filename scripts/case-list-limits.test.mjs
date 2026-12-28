import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  DASHBOARD_HOME_CASES_LIMIT,
  MAX_ORG_CASES_LIST,
} from "../src/lib/cases/case-list-limits.ts";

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