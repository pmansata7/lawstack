import { describe, it } from "node:test";
import assert from "node:assert/strict";

const CLIENT_INTAKE_UNAVAILABLE_MESSAGE =
  "Intake is temporarily unavailable. Please contact your law firm directly.";

describe("client intake platform unavailable copy", () => {
  it("uses a client-friendly message", () => {
    assert.match(CLIENT_INTAKE_UNAVAILABLE_MESSAGE, /temporarily unavailable/);
  });
});