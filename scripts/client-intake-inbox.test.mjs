import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const INTAKE_INBOX_PAGE_PATH = new URL(
  "../src/app/(workspace)/dashboard/intake/page.tsx",
  import.meta.url,
);
const INBOX_COMPONENT_PATH = new URL(
  "../src/components/client-intake/client-intake-inbox.tsx",
  import.meta.url,
);
const LINKS_API_PATH = new URL("../src/app/api/client-intake-links/route.ts", import.meta.url);

describe("client intakes (/dashboard/intake)", () => {
  it("uses the shared inbox UI with invitation and submitted tabs", () => {
    const page = readFileSync(INTAKE_INBOX_PAGE_PATH, "utf8");
    assert.match(page, /ClientIntakeInbox/, "page renders ClientIntakeInbox");
    assert.match(page, /Client intakes/, "page title reflects unified intakes");

    const inbox = readFileSync(INBOX_COMPONENT_PATH, "utf8");
    assert.match(inbox, /Invitations/, "inbox lists invitations");
    assert.match(inbox, /Submitted/, "inbox lists submitted intakes");
    assert.match(inbox, /scope:\s*"inbox"/, "inbox fetches scope=inbox");
  });

  it("requires client name and email when creating lawyer invites", () => {
    const api = readFileSync(LINKS_API_PATH, "utf8");
    assert.match(api, /Enter the client's name/, "API requires name");
    assert.match(api, /findActiveLawyerIntakeInvite/, "API deduplicates active invites");
  });
});