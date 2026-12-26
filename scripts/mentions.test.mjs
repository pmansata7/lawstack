import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { extractMentionEmails } from "../src/lib/collaboration/mentions.ts";

describe("extractMentionEmails", () => {
  it("pulls unique @email mentions from comment text", () => {
    assert.deepEqual(
      extractMentionEmails(
        "Please review @Alice@Firm.com and cc @bob@firm.com — thanks @Alice@Firm.COM",
      ),
      ["alice@firm.com", "bob@firm.com"],
    );
  });

  it("returns empty for no mentions", () => {
    assert.deepEqual(extractMentionEmails("No tags here."), []);
  });
});