import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  formatCaseCaptionTitle,
  matchesCaseDeleteConfirmation,
} from "../src/lib/legal/case-caption.ts";

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

describe("case delete title confirmation", () => {
  it("accepts formatted caption title when stored title has dangling versus", () => {
    const legacyRow = {
      title: "Promo Slowmo v.",
      plaintiff: null,
      defendant: null,
      opposingParty: null,
    };

    assert.equal(formatCaseCaptionTitle(legacyRow), "Promo Slowmo");
    assert.equal(matchesCaseDeleteConfirmation("Promo Slowmo", legacyRow), true);
    assert.equal(
      matchesCaseDeleteConfirmation("  Promo Slowmo  ", legacyRow),
      true,
    );
    assert.equal(
      matchesCaseDeleteConfirmation("Promo Slowmo v.", legacyRow),
      true,
    );
  });

  it("accepts formatted caption title derived from stored party fields", () => {
    const partyRow = {
      title: "v. Acme Corp",
      plaintiff: "Jane Doe",
      defendant: null,
      opposingParty: "Acme Corp",
    };

    assert.equal(formatCaseCaptionTitle(partyRow), "Jane Doe v. Acme Corp");
    assert.equal(
      matchesCaseDeleteConfirmation("Jane Doe v. Acme Corp", partyRow),
      true,
    );
    assert.equal(matchesCaseDeleteConfirmation("v. Acme Corp", partyRow), true);
  });

  it("rejects empty, partial, or mismatched confirmation titles", () => {
    const row = {
      title: "Promo Slowmo v.",
      plaintiff: null,
      defendant: null,
      opposingParty: null,
    };

    assert.equal(matchesCaseDeleteConfirmation("", row), false);
    assert.equal(matchesCaseDeleteConfirmation("   ", row), false);
    assert.equal(matchesCaseDeleteConfirmation("Promo", row), false);
    assert.equal(matchesCaseDeleteConfirmation("promo slowmo", row), false);
    assert.equal(matchesCaseDeleteConfirmation("Other Case", row), false);
  });

  it("DELETE /api/cases/[id] selects party fields and validates with matchesCaseDeleteConfirmation", () => {
    const route = read("src/app/api/cases/[id]/route.ts");
    assert.match(route, /matchesCaseDeleteConfirmation/);
    assert.match(route, /plaintiff:\s*true/);
    assert.match(route, /defendant:\s*true/);
    assert.match(route, /opposingParty:\s*true/);
  });

  it("DeleteCaseDialog trims input and CaseSetupPage formats caseTitle", () => {
    const dialog = read("src/components/cases/delete-case-dialog.tsx");
    const setupPage = read("src/app/cases/[id]/setup/page.tsx");

    assert.match(dialog, /confirm\.trim\(\)\s*===\s*expectedTitle/);
    assert.match(setupPage, /formatCaseCaptionTitle\(caseData\)/);
    assert.match(setupPage, /<DeleteCaseDialog\s+caseId=\{id\}\s+caseTitle=\{caseTitle\}/);
  });
});
