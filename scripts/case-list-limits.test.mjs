import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { MAX_ORG_CASES_LIST } from "../src/lib/cases/case-list-limits.ts";

describe("MAX_ORG_CASES_LIST", () => {
  it("is a positive safety cap for matter list queries", () => {
    assert.equal(typeof MAX_ORG_CASES_LIST, "number");
    assert.ok(MAX_ORG_CASES_LIST >= 100);
    assert.ok(MAX_ORG_CASES_LIST <= 10_000);
  });
});