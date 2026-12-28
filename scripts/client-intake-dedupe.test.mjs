import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  isClientIntakeInviteActive,
  normalizeClientIntakeEmail,
} from "../src/lib/client-intake/dedupe-helpers.ts";
describe("client intake dedupe helpers", () => {
  it("normalizes email for matching", () => {
    assert.equal(normalizeClientIntakeEmail("  Jane@Example.COM "), "jane@example.com");
  });

  it("treats revoked and completed links as inactive", () => {
    assert.equal(
      isClientIntakeInviteActive({
        revokedAt: new Date(),
        status: "PENDING",
        expiresAt: null,
      }),
      false,
    );
    assert.equal(
      isClientIntakeInviteActive({
        revokedAt: null,
        status: "COMPLETED",
        expiresAt: null,
      }),
      false,
    );
    assert.equal(
      isClientIntakeInviteActive({
        revokedAt: null,
        status: "PENDING",
        expiresAt: new Date(Date.now() - 1),
      }),
      false,
    );
    assert.equal(
      isClientIntakeInviteActive({
        revokedAt: null,
        status: "IN_PROGRESS",
        expiresAt: null,
      }),
      true,
    );
  });

});