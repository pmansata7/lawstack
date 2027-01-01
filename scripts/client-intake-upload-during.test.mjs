import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  hiddenClientIntakeUploadMatterCaseWhere,
  isHiddenClientIntakeUploadMatter,
} from "../src/lib/client-intake/intake-upload-matter-policy.ts";
import { clientIntakeLinkCanOfferDocumentUpload } from "../src/lib/client-intake/document-upload-policy.ts";
import {
  shouldDeleteExpiredPublicIntake,
  shouldSendPublicIntakeExpiryWarning,
} from "../src/lib/client-intake/public-lifecycle.ts";

const root = process.cwd();
const read = (rel) => readFileSync(path.join(root, rel), "utf8");

describe("client intake upload during active intake", () => {
  it("hides provisioned matters from firm case lists until intake is submitted", () => {
    assert.equal(
      isHiddenClientIntakeUploadMatter({
        status: "IN_PROGRESS",
        uploadMatterProvisionedAt: new Date(),
      }),
      true,
    );
    assert.equal(
      isHiddenClientIntakeUploadMatter({
        status: "COMPLETED",
        uploadMatterProvisionedAt: new Date(),
      }),
      false,
    );
    assert.deepEqual(hiddenClientIntakeUploadMatterCaseWhere(), {
      NOT: {
        clientIntakeLinks: {
          some: {
            uploadMatterProvisionedAt: { not: null },
            status: { not: "COMPLETED" },
          },
        },
      },
    });
    assert.match(
      read("src/lib/cases/case-access-policy.ts"),
      /intake-upload-matter-policy/,
    );
  });

  it("still expires unfinished public drafts when an upload matter was provisioned", () => {
    const expiredAt = new Date(Date.now() - 60_000);
    const withProvisionedMatter = {
      source: "FIRM_PORTAL",
      status: "IN_PROGRESS",
      caseId: "case_1",
      uploadMatterProvisionedAt: new Date(),
      expiresAt: expiredAt,
      createdAt: new Date(),
      revokedAt: null,
      clientEmail: "client@example.com",
      expiryWarningSentAt: null,
    };
    assert.equal(shouldDeleteExpiredPublicIntake(withProvisionedMatter), true);
    assert.equal(
      shouldSendPublicIntakeExpiryWarning({
        ...withProvisionedMatter,
        expiresAt: new Date(Date.now() + 20 * 86_400_000),
      }),
      false,
    );
    assert.equal(
      shouldDeleteExpiredPublicIntake({
        source: "FIRM_PORTAL",
        status: "IN_PROGRESS",
        caseId: "case_existing",
        expiresAt: expiredAt,
        createdAt: new Date(),
      }),
      false,
    );
  });

  it("offers document upload during intake once contact details are saved", () => {
    const base = {
      caseId: null,
      status: "IN_PROGRESS",
      revokedAt: null,
      expiresAt: new Date(Date.now() + 86_400_000),
      clientName: "Jane Smith",
      clientEmail: "jane@example.com",
      clientPhone: "555-0100",
    };
    assert.equal(clientIntakeLinkCanOfferDocumentUpload(base), true);
    assert.equal(
      clientIntakeLinkCanOfferDocumentUpload({ ...base, clientPhone: null }),
      false,
      "contact details are required before uploads can be accepted",
    );
    assert.equal(
      clientIntakeLinkCanOfferDocumentUpload({ ...base, caseId: "case_1" }),
      true,
    );
    assert.equal(
      clientIntakeLinkCanOfferDocumentUpload({ ...base, revokedAt: new Date() }),
      false,
    );
    assert.equal(
      clientIntakeLinkCanOfferDocumentUpload({
        ...base,
        expiresAt: new Date(Date.now() - 1000),
      }),
      false,
    );
    assert.equal(
      clientIntakeLinkCanOfferDocumentUpload({
        ...base,
        status: "COMPLETED",
      }),
      false,
      "a completed link without a matter cannot accept uploads",
    );
    assert.equal(clientIntakeLinkCanOfferDocumentUpload(null), false);
  });

  it("provisions uploads on public meta load and keeps provisioned intakes on their own thread", () => {
    const service = read("src/lib/client-intake/service.ts");
    assert.match(service, /getPublicIntakeMeta[\s\S]*ensureClientIntakeUploadMatter/);
    assert.match(service, /clientIntakeLinkCanOfferDocumentUpload/);
    assert.match(service, /shouldUseCaseLinkedIntakeSession/);
    assert.match(service, /link\.uploadMatterProvisionedAt/);
    assert.match(service, /linkMessages\.length > 0 \? linkMessages : sessionMessages/);

    const complete = read("src/lib/client-intake/complete.ts");
    assert.match(complete, /usablePrefill/);
    assert.match(complete, /linkMessages\.length > 0 \? linkMessages : sessionMessages/);
    assert.match(complete, /ensureWitnessRecordForIntake/);
  });

  it("provisions an upload matter after contact save and on evidence upload", () => {
    assert.match(read("src/lib/client-intake/service.ts"), /ensureClientIntakeUploadMatter/);
    assert.match(read("src/lib/client-intake/upload-evidence.ts"), /ensureClientIntakeUploadMatter/);
    assert.match(
      read("prisma/schema.prisma"),
      /uploadMatterProvisionedAt/,
    );
    assert.match(
      read("src/lib/client-intake/complete.ts"),
      /uploadMatterProvisionedAt/,
    );
    assert.match(
      read("src/lib/client-intake/public-lifecycle-service.ts"),
      /uploadMatterProvisionedAt/,
    );
    assert.match(read("src/lib/client-intake/upload-evidence.ts"), /getClientIntakeLinkMetaByToken/);
    assert.match(read("src/lib/client-intake/upload-evidence.ts"), /getClientIntakeLinkByToken/);
    assert.match(
      read("src/lib/client-intake/intake-upload-matter.ts"),
      /updateMany\(\s*\{\s*where:\s*\{\s*id:\s*link\.id,\s*caseId:\s*null/,
    );
  });
});