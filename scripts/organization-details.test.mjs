import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  canEditOrganizationDetails,
  MAX_ORG_NAME_LENGTH,
  parseOrganizationDetailsPatch,
  validateOrganizationName,
  validateOrganizationType,
  validateOrganizationWebsite,
} from "../src/lib/settings/organization-details.ts";

describe("organization details permissions", () => {
  it("allows owners, admins, and super admins", () => {
    assert.equal(canEditOrganizationDetails("OWNER"), true);
    assert.equal(canEditOrganizationDetails("ADMIN"), true);
    assert.equal(canEditOrganizationDetails("admin"), true);
    assert.equal(canEditOrganizationDetails("VIEWER", true), true);
  });

  it("denies non-admin member roles", () => {
    assert.equal(canEditOrganizationDetails("ATTORNEY"), false);
    assert.equal(canEditOrganizationDetails("PARALEGAL"), false);
    assert.equal(canEditOrganizationDetails("VIEWER"), false);
  });
});

describe("organization name validation", () => {
  it("trims valid names", () => {
    const res = validateOrganizationName("  Smith & Associates  ");
    assert.deepEqual(res, { ok: true, name: "Smith & Associates" });
  });

  it("rejects empty or overly long names", () => {
    assert.equal(validateOrganizationName("").ok, false);
    assert.equal(validateOrganizationName("   ").ok, false);
    assert.equal(validateOrganizationName(null).ok, false);
    assert.equal(
      validateOrganizationName("A".repeat(MAX_ORG_NAME_LENGTH + 1)).ok,
      false,
    );
  });
});

describe("organization type validation", () => {
  it("accepts valid enum values and rejects unknown values", () => {
    assert.deepEqual(validateOrganizationType("LAW_FIRM"), {
      ok: true,
      type: "LAW_FIRM",
    });
    assert.deepEqual(validateOrganizationType("IN_HOUSE"), {
      ok: true,
      type: "IN_HOUSE",
    });
    assert.deepEqual(validateOrganizationType("COURT"), {
      ok: true,
      type: "COURT",
    });
    assert.equal(validateOrganizationType("OTHER").ok, false);
    assert.equal(validateOrganizationType("").ok, false);
  });
});

describe("organization website validation", () => {
  it("clears empty or null websites", () => {
    assert.deepEqual(validateOrganizationWebsite(null), {
      ok: true,
      website: null,
    });
    assert.deepEqual(validateOrganizationWebsite(""), {
      ok: true,
      website: null,
    });
    assert.deepEqual(validateOrganizationWebsite("   "), {
      ok: true,
      website: null,
    });
  });

  it("normalizes scheme-less domains and preserves paths", () => {
    assert.deepEqual(validateOrganizationWebsite("smithlaw.com"), {
      ok: true,
      website: "https://smithlaw.com",
    });
    assert.deepEqual(validateOrganizationWebsite("https://smithlaw.com/"), {
      ok: true,
      website: "https://smithlaw.com",
    });
    assert.deepEqual(validateOrganizationWebsite("http://smithlaw.com/contact"), {
      ok: true,
      website: "http://smithlaw.com/contact",
    });
  });

  it("rejects unsafe schemes, spaces, and invalid hostnames", () => {
    assert.equal(validateOrganizationWebsite("javascript:alert(1)").ok, false);
    assert.equal(validateOrganizationWebsite("ftp://smithlaw.com").ok, false);
    assert.equal(validateOrganizationWebsite("smith law.com").ok, false);
    assert.equal(validateOrganizationWebsite("localhost").ok, false);
  });
});

describe("parseOrganizationDetailsPatch", () => {
  it("parses partial and full patches", () => {
    assert.deepEqual(
      parseOrganizationDetailsPatch({
        name: "Case Guy LLP",
        type: "IN_HOUSE",
        website: "caseguy.com",
      }),
      {
        ok: true,
        data: {
          name: "Case Guy LLP",
          type: "IN_HOUSE",
          website: "https://caseguy.com",
        },
      },
    );

    assert.deepEqual(parseOrganizationDetailsPatch({ website: "" }), {
      ok: true,
      data: { website: null },
    });
  });

  it("rejects empty or non-object payloads", () => {
    assert.equal(parseOrganizationDetailsPatch(null).ok, false);
    assert.equal(parseOrganizationDetailsPatch([]).ok, false);
    assert.equal(parseOrganizationDetailsPatch({}).ok, false);
    assert.equal(parseOrganizationDetailsPatch({ unknown: "value" }).ok, false);
  });
});
