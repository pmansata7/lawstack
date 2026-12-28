import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const page = readFileSync(
  new URL(
    "../src/app/(workspace)/admin/organizations/page.tsx",
    import.meta.url,
  ),
  "utf8",
);
const panel = readFileSync(
  new URL(
    "../src/components/admin/admin-organizations-panel.tsx",
    import.meta.url,
  ),
  "utf8",
);

describe("admin organizations SSR defer", () => {
  it("organizations page does not query prisma on the server", () => {
    assert.doesNotMatch(page, /prisma/);
    assert.match(page, /AdminOrganizationsPanel/);
    assert.match(page, /isSuperAdminSession/);
  });

  it("client panel loads organizations from admin API", () => {
    assert.match(panel, /\/api\/admin\/organizations/);
    assert.match(panel, /getAuthFetchHeaders/);
    assert.match(panel, /useEffect/);
    assert.doesNotMatch(panel, /initialOrganizations/);
  });
});