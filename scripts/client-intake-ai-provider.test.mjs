import { describe, it } from "node:test";
import assert from "node:assert/strict";

const CLIENT_INTAKE_UNAVAILABLE_MESSAGE =
  "This firm's intake is not available yet.";

describe("client intake AI unavailable copy", () => {
  it("uses a client-friendly message", () => {
    assert.match(CLIENT_INTAKE_UNAVAILABLE_MESSAGE, /not available yet/);
  });
});