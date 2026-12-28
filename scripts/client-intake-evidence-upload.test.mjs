import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  clientIntakeLinkAllowsDocumentUpload,
} from "../src/lib/client-intake/document-upload-policy.ts";
import { parsePublicIntakeEvidenceFields } from "../src/lib/client-intake/public-evidence-form.ts";
import {
  evidenceUploadTooLarge,
  formatEvidenceUploadLimit,
} from "../src/lib/evidence/evidence-upload-limits.ts";
import {
  isAllowedPublicEvidenceUploadFile,
} from "../src/lib/evidence/public-evidence-upload-policy.ts";
import {
  sanitizeEvidenceRelativePath,
  sanitizeEvidenceStorageFileName,
} from "../src/lib/evidence/sanitize-upload-filename.ts";

describe("client intake document upload", () => {
  it("allows upload when link is valid and tied to a matter", () => {
    assert.equal(
      clientIntakeLinkAllowsDocumentUpload({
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
        caseId: "case_1",
        revokedAt: new Date(),
        expiresAt: null,
      }),
      false,
    );
    assert.equal(
      clientIntakeLinkAllowsDocumentUpload({
        caseId: "case_1",
        revokedAt: null,
        expiresAt: new Date(Date.now() - 1000),
      }),
      false,
    );
    assert.equal(
      clientIntakeLinkAllowsDocumentUpload({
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

  it("sanitizes storage file names and relative paths", () => {
    assert.equal(sanitizeEvidenceStorageFileName("../../secret.pdf"), "secret.pdf");
    assert.equal(sanitizeEvidenceStorageFileName(".."), null);
    assert.equal(sanitizeEvidenceRelativePath("folder/../ok.docx"), "folder/ok.docx");
  });

  it("allows common legal file types and blocks executables on public upload", () => {
    assert.equal(
      isAllowedPublicEvidenceUploadFile({
        name: "contract.pdf",
        type: "application/pdf",
        size: 100,
      }),
      true,
    );
    assert.equal(
      isAllowedPublicEvidenceUploadFile({
        name: "malware.exe",
        type: "application/octet-stream",
        size: 100,
      }),
      false,
    );
    assert.equal(
      isAllowedPublicEvidenceUploadFile({
        name: "page.html",
        type: "text/html",
        size: 100,
      }),
      false,
    );
    assert.equal(
      isAllowedPublicEvidenceUploadFile({
        name: "malware.pdf",
        type: "application/x-msdownload",
        size: 100,
      }),
      false,
    );
    assert.equal(
      isAllowedPublicEvidenceUploadFile({
        name: "scan",
        type: "application/pdf",
        size: 100,
      }),
      false,
    );
  });

  it("validates optional public upload form fields with Zod", () => {
    const ok = parsePublicIntakeEvidenceFields({
      title: "Lease agreement",
      type: "DOCUMENT",
    });
    assert.equal(ok.ok, true);
    const bad = parsePublicIntakeEvidenceFields({ type: "NOT_A_TYPE" });
    assert.equal(bad.ok, false);
  });
});