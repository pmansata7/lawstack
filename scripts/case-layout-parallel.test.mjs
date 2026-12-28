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

describe("case layout parallel SSR", () => {
  it("layout does not await shell before rendering page children", () => {
    assert.doesNotMatch(layout, /getCaseShellForSession/);
    assert.match(layout, /CaseNavShellLoader/);
    assert.match(layout, /Suspense/);
  });

  it("shell nav loads in a dedicated async loader", () => {
    assert.match(shellLoader, /getCaseShellForSession/);
    assert.match(shellLoader, /CaseNavWithWorkflow/);
  });
});