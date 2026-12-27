import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const INTAKE_INBOX_PAGE_PATH = new URL(
  "../src/app/(workspace)/dashboard/intake/page.tsx",
  import.meta.url,
);

describe("client intake inbox (/dashboard/intake)", () => {
  it("queries only completed intake links and does not render incomplete statuses", () => {
    const source = readFileSync(INTAKE_INBOX_PAGE_PATH, "utf8");
    assert.match(
      source,
      /where:\s*\{\s*organizationId:\s*session\.orgId,\s*status:\s*"COMPLETED"\s*\}/,
      "/dashboard/intake must filter clientIntakeLink query to status: COMPLETED",
    );
    assert.doesNotMatch(
      source,
      /Not started|In progress|Open client view/,
      "/dashboard/intake should not render unstarted or in-progress intake states",
    );
  });
});
