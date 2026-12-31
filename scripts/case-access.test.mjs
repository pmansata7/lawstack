import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canAccessAllOrgCases,
  caseByIdWhere,
  caseListWhere,
} from "../src/lib/cases/case-access-policy.ts";
import { hiddenClientIntakeUploadMatterCaseWhere } from "../src/lib/client-intake/intake-upload-matter-policy.ts";

const HIDE_DRAFT_INTAKE_MATTERS = hiddenClientIntakeUploadMatterCaseWhere();

const ORG_ADMIN = {
  id: "user_admin",
  orgId: "org_1",
  role: "ADMIN",
  isOrgAdmin: true,
  isSuperAdmin: false,
  email: "admin@firm.com",
};

const LAWYER = {
  id: "user_lawyer",
  orgId: "org_1",
  role: "ATTORNEY",
  isOrgAdmin: false,
  isSuperAdmin: false,
  email: "lawyer@firm.com",
};

describe("caseListWhere", () => {
  it("org admins filter by organization only", () => {
    assert.deepEqual(caseListWhere(ORG_ADMIN), {
      organizationId: "org_1",
      ...HIDE_DRAFT_INTAKE_MATTERS,
    });
  });

  it("end users require a collaboration row", () => {
    assert.deepEqual(caseListWhere(LAWYER), {
      organizationId: "org_1",
      ...HIDE_DRAFT_INTAKE_MATTERS,
      collaborators: { some: { userId: "user_lawyer" } },
    });
  });
});

describe("caseByIdWhere", () => {
  it("scopes a single matter id with the same ACL rules", () => {
    assert.deepEqual(caseByIdWhere(LAWYER, "case_abc"), {
      id: "case_abc",
      organizationId: "org_1",
      ...HIDE_DRAFT_INTAKE_MATTERS,
      collaborators: { some: { userId: "user_lawyer" } },
    });
  });
});

describe("canAccessAllOrgCases", () => {
  it("is true for org admin and false for assigned lawyers without admin role", () => {
    assert.equal(canAccessAllOrgCases(ORG_ADMIN), true);
    assert.equal(canAccessAllOrgCases(LAWYER), false);
  });
});