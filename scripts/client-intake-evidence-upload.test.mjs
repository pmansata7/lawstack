import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  clientIntakeLinkAllowsDocumentUpload,
} from "../src/lib/client-intake/document-upload-policy.ts";
import {
  evidenceUploadTooLarge,
  formatEvidenceUploadLimit,
} from "../src/lib/evidence/evidence-upload-limits.ts";

describe("client intake document upload", () => {
  it("allows upload when link is valid and tied to a matter", () => {
    assert.equal(
      clientIntakeLinkAllowsDocumentUpload({
        id: "link_1",
        caseId: "case_1",
        revokedAt: null,
        expiresAt: null,
      }),
      true,
    );
  });

  it("blocks upload when link expired, revoked, or has no matter", () => {
    assert.equal(
      clientIntakeLinkAllowsDocumentUpload({
        id: "link_1",
        caseId: "case_1",
        revokedAt: new Date(),
        expiresAt: null,
      }),
      false,
    );
    assert.equal(
      clientIntakeLinkAllowsDocumentUpload({
        id: "link_1",
        caseId: "case_1",
        revokedAt: null,
        expiresAt: new Date(Date.now() - 1000),
      }),
      false,
    );
    assert.equal(
      clientIntakeLinkAllowsDocumentUpload({
        id: "link_1",
        caseId: null,
        revokedAt: null,
        expiresAt: null,
      }),
      false,
    );
    assert.equal(clientIntakeLinkAllowsDocumentUpload(null), false);
  });

  it("enforces per-file size limit copy", () => {
    assert.equal(formatEvidenceUploadLimit(), "50 MB");
    assert.equal(evidenceUploadTooLarge(50 * 1024 * 1024), false);
    assert.equal(evidenceUploadTooLarge(50 * 1024 * 1024 + 1), true);
  });
});