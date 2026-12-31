import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  hiddenClientIntakeUploadMatterCaseWhere,
  isHiddenClientIntakeUploadMatter,
} from "../src/lib/client-intake/intake-upload-matter-policy.ts";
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