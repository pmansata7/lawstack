import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const page = readFileSync(
  new URL("../src/app/cases/[id]/facts/page.tsx", import.meta.url),
  "utf8",
);
const tasks = readFileSync(
  new URL("../src/components/cases/case-tasks-panel.tsx", import.meta.url),
  "utf8",
);
const team = readFileSync(
  new URL("../src/components/cases/case-team-panel.tsx", import.meta.url),
  "utf8",
);

describe("facts page sidebar panels SSR defer", () => {
  it("facts page does not preload tasks or team on the server", () => {
    assert.doesNotMatch(page, /loadCaseTasksForSession/);
    assert.doesNotMatch(page, /loadCaseTeamForSession/);
    assert.match(page, /getCaseForSession/);
  });

  it("panels fetch from case APIs when SSR props omitted", () => {
    assert.match(tasks, /initialTasks\??: Task/);
    assert.match(tasks, /fetchOnMount/);
    assert.match(team, /initialTeam\??: TeamSnapshot/);
    assert.match(team, /\/api\/cases\/\$\{caseId\}\/collaborators/);
  });
});