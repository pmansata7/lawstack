import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { rootAuthCallbackRedirectPath } from "../src/lib/auth/root-auth-callback-path.ts";

function params(search = "") {
  return new URL(`https://lawstack.test/${search ? `?${search.replace(/^\?/, "")}` : ""}`).searchParams;
}

describe("rootAuthCallbackRedirectPath", () => {
  it("forwards /?code= to /auth/callback with query preserved", () => {
    const target = rootAuthCallbackRedirectPath(
      "/",
      params("code=pkce-example&type=signup"),
    );
    assert.equal(target, "/auth/callback?code=pkce-example&type=signup");
  });

  it("ignores plain marketing / without auth query params", () => {
    assert.equal(rootAuthCallbackRedirectPath("/", params()), null);
  });

  it("ignores non-root paths", () => {
    assert.equal(
      rootAuthCallbackRedirectPath("/dashboard", params("code=x")),
      null,
    );
  });
});