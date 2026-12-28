import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const layout = readFileSync(
  new URL("../src/app/cases/[id]/layout.tsx", import.meta.url),
  "utf8",
);
const shellLoader = readFileSync(
  new URL("../src/components/cases/case-shell-loader.tsx", import.meta.url),
  "utf8",
);
const getCaseForOrg = readFileSync(
  new URL("../src/lib/cases/get-case-for-org.ts", import.meta.url),
  "utf8",
);
const factsPage = readFileSync(
  new URL("../src/app/cases/[id]/facts/page.tsx", import.meta.url),
  "utf8",
);
const analysisPage = readFileSync(
  new URL("../src/app/cases/[id]/analysis/page.tsx", import.meta.url),
  "utf8",
);
const setupPage = readFileSync(
  new URL("../src/app/cases/[id]/setup/page.tsx", import.meta.url),
  "utf8",
);

describe("case layout parallel SSR — access + dedupe pins", () => {
  it("layout still authenticates via getSession and does not await shell", () => {
    assert.match(layout, /getSession/);
    assert.doesNotMatch(layout, /getCaseShellForSession/);
    assert.match(layout, /CaseNavShellLoader/);
    assert.match(layout, /CaseMobileHeaderTitle/);
    assert.match(layout, /Suspense/);
  });

  it("shell fetch is wrapped in React cache for request dedupe", () => {
    assert.match(getCaseForOrg, /import \{ cache \} from "react"/);
    assert.match(getCaseForOrg, /const fetchCaseShellForSession = cache\(/);
    assert.match(
      getCaseForOrg,
      /export async function getCaseShellForSession/,
    );
    assert.match(
      getCaseForOrg,
      /return fetchCaseShellForSession\(sessionCacheKey\(session\), session, id\)/,
    );
  });

  it("mobile title and nav shell share loadCaseShellOrRedirect", () => {
    assert.match(shellLoader, /async function loadCaseShellOrRedirect/);
    assert.match(shellLoader, /getCaseShellForSession/);
    const loaderCallCount = (
      shellLoader.match(/await loadCaseShellOrRedirect\(session, caseId\)/g) ||
      []
    ).length;
    assert.equal(
      loaderCallCount,
      2,
      "CaseNavShellLoader and CaseMobileHeaderTitle should both call the shared loader",
    );
  });

  it("case pages still enforce access via getCaseForSession independently", () => {
    for (const [name, source] of [
      ["facts", factsPage],
      ["analysis", analysisPage],
      ["setup", setupPage],
    ]) {
      assert.match(
        source,
        /getCaseForSession/,
        `${name} page must call getCaseForSession`,
      );
      assert.match(
        source,
        /if \(!caseData\) notFound\(\)/,
        `${name} page must notFound when case is inaccessible`,
      );
    }
  });
});
