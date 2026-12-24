import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  normalizeIntakeSlug,
  validateIntakeSlug,
} from "../src/lib/client-intake/intake-slug.ts";

describe("intake slug", () => {
  it("normalizes human input", () => {
    assert.equal(normalizeIntakeSlug(" Smith & Associates "), "smith-associates");
    assert.equal(normalizeIntakeSlug("Acme_Law_2024"), "acme-law-2024");
  });

  it("rejects reserved and invalid slugs", () => {
    const reserved = validateIntakeSlug("dashboard");
    assert.equal(reserved.ok, false);
    const short = validateIntakeSlug("ab");
    assert.equal(short.ok, false);
    const ok = validateIntakeSlug("riverside-law");
    assert.equal(ok.ok, true);
    if (ok.ok) assert.equal(ok.slug, "riverside-law");
  });
});