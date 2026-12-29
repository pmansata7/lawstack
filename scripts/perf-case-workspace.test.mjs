import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

describe("Case workspace SSR, API & mutation performance invariants", () => {
  it("analysis, draft, and review pages use slim nested selects and trimmed RSC props", () => {
    const includes = readFileSync(
      new URL("../src/lib/cases/case-workflow-includes.ts", import.meta.url),
      "utf8",
    );
    assert.match(includes, /export const caseReviewInclude/);
    const draftBlock = includes.slice(
      includes.indexOf("export const caseDraftInclude"),
      includes.indexOf("export const caseReviewInclude"),
    );
    assert.doesNotMatch(draftBlock, /content:\s*true/);
    assert.doesNotMatch(draftBlock, /comments:/);

    const analysisPage = readFileSync(
      new URL("../src/app/cases/[id]/analysis/page.tsx", import.meta.url),
      "utf8",
    );
    const draftPage = readFileSync(
      new URL("../src/app/cases/[id]/draft/page.tsx", import.meta.url),
      "utf8",
    );
    const reviewPage = readFileSync(
      new URL("../src/app/cases/[id]/review/page.tsx", import.meta.url),
      "utf8",
    );
    assert.match(analysisPage, /\{\s*analyses:\s*caseData\.analyses\s*\}/);
    assert.match(draftPage, /\{\s*drafts:\s*caseData\.drafts\s*\}/);
    assert.match(reviewPage, /caseReviewInclude/);
  });

  it("GET /api/cases/[id]/transcripts computes 280-char SQL preview instead of fetching full transcript content", () => {
    const route = readFileSync(
      new URL("../src/app/api/cases/[id]/transcripts/route.ts", import.meta.url),
      "utf8",
    );
    assert.match(route, /LEFT\(content,\s*280\)/);
    assert.match(route, /LIMIT/);
  });

  it("GET /api/cases/[id]/intake selects slim fields without full messages JSON", () => {
    const route = readFileSync(
      new URL("../src/app/api/cases/[id]/intake/route.ts", import.meta.url),
      "utf8",
    );
    assert.match(route, /pendingQuestions:\s*true/);
    assert.doesNotMatch(route, /messages:\s*true/);
  });

  it("facts-primary and facts-secondary query child tables directly by caseId after verifying access", () => {
    const primary = readFileSync(
      new URL("../src/app/api/cases/[id]/facts-primary/route.ts", import.meta.url),
      "utf8",
    );
    const secondary = readFileSync(
      new URL(
        "../src/app/api/cases/[id]/facts-secondary/route.ts",
        import.meta.url,
      ),
      "utf8",
    );
    assert.match(primary, /\{\s*caseId:\s*id\s*\}/);
    assert.match(secondary, /where:\s*\{\s*caseId:\s*id\s*\}/);
  });

  it("secondary facts tabs, LegalElementsTab, ReviewView, and DraftReviewPanel avoid redundant router.refresh() calls", () => {
    for (const relPath of [
      "../src/components/cases/timeline-tab.tsx",
      "../src/components/cases/witnesses-tab.tsx",
      "../src/components/cases/damages-tab.tsx",
      "../src/components/cases/legal-elements-tab.tsx",
      "../src/components/cases/review-view.tsx",
      "../src/components/cases/draft-review-panel.tsx",
    ]) {
      const content = readFileSync(new URL(relPath, import.meta.url), "utf8");
      assert.doesNotMatch(
        content,
        /router\.refresh\(\)/,
        `${relPath} should update local state without router.refresh()`,
      );
    }
  });

  it("ReviewView isolates comment composer and pre-groups comments with useMemo", () => {
    const review = readFileSync(
      new URL("../src/components/cases/review-view.tsx", import.meta.url),
      "utf8",
    );
    assert.match(review, /function SectionCommentComposer/);
    assert.match(review, /commentsBySection = useMemo/);
  });

  it("FactsTabs lazy-loads FactsIntakeReviewDialog and avoids joining IDs for remount keys", () => {
    const factsTabs = readFileSync(
      new URL("../src/components/cases/facts-tabs.tsx", import.meta.url),
      "utf8",
    );
    assert.doesNotMatch(factsTabs, /\.map\(\([a-z]+\) => [a-z]+\.id\)\.join\(/);
    assert.match(factsTabs, /import\("@\/components\/cases\/facts-intake-review-dialog"\)/);
  });
});
