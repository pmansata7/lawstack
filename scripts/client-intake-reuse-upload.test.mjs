import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  computeRenewedIntakeExpiry,
  isClientIntakeLinkExpired,
  isFirmSessionLinkUsable,
  isSubmittedIntakeLinkReusable,
} from "../src/lib/client-intake/dedupe-helpers.ts";
import { buildPublicIntakeTurnResponse } from "../src/lib/client-intake/public-turn-response.ts";
import { renderClientIntakeInviteEmail } from "../src/lib/email/templates.ts";

const root = process.cwd();
const read = (rel) => readFileSync(path.join(root, rel), "utf8");

describe("submitted intake reuse helpers", () => {
  it("identifies submitted intake links that can be reused for uploads", () => {
    assert.equal(
      isSubmittedIntakeLinkReusable({
        status: "COMPLETED",
        caseId: "case_123",
        revokedAt: null,
      }),
      true,
    );
    assert.equal(
      isSubmittedIntakeLinkReusable({
        status: "IN_PROGRESS",
        caseId: "case_123",
        revokedAt: null,
      }),
      false,
    );
    assert.equal(
      isSubmittedIntakeLinkReusable({
        status: "COMPLETED",
        caseId: null,
        revokedAt: null,
      }),
      false,
    );
    assert.equal(
      isSubmittedIntakeLinkReusable({
        status: "COMPLETED",
        caseId: "case_123",
        revokedAt: new Date().toISOString(),
      }),
      false,
    );
  });

  it("detects link expiration across Date, ISO string, and null values", () => {
    const now = 1_700_000_000_000;
    assert.equal(isClientIntakeLinkExpired({ expiresAt: null }, now), false);
    assert.equal(
      isClientIntakeLinkExpired({ expiresAt: new Date(now + 60_000) }, now),
      false,
    );
    assert.equal(
      isClientIntakeLinkExpired({ expiresAt: new Date(now - 1) }, now),
      true,
    );
    assert.equal(
      isClientIntakeLinkExpired(
        { expiresAt: new Date(now - 5_000).toISOString() },
        now,
      ),
      true,
    );
  });

  it("computes renewed expiry cleanly when reusing a submitted intake link", () => {
    const now = 1_700_000_000_000;
    const future = new Date(now + 10 * 86_400_000);
    const past = new Date(now - 1_000);

    // Preserves an active expiry when expiresInDays is omitted
    assert.equal(computeRenewedIntakeExpiry(future, undefined, now)?.getTime(), future.getTime());

    // Auto-renews an expired link to +30 days when expiresInDays is omitted
    assert.equal(
      computeRenewedIntakeExpiry(past, undefined, now)?.getTime(),
      now + 30 * 86_400_000,
    );

    // Applies explicit expiresInDays
    assert.equal(
      computeRenewedIntakeExpiry(future, 7, now)?.getTime(),
      now + 7 * 86_400_000,
    );

    // Clears expiry when null is explicitly passed
    assert.equal(computeRenewedIntakeExpiry(future, null, now), null);
  });

  it("reuses completed firm portal sessions that have a caseId instead of creating a 2nd intake", () => {
    const now = 1_700_000_000_000;
    const base = {
      organizationId: "org_1",
      source: "FIRM_PORTAL",
      revokedAt: null,
      expiresAt: null,
      status: "COMPLETED",
      intakePhase: "complete",
      caseId: "case_99",
    };

    assert.equal(isFirmSessionLinkUsable(base, "org_1", now), true);
    assert.equal(
      isFirmSessionLinkUsable({ ...base, caseId: null }, "org_1", now),
      false,
    );
    assert.equal(isFirmSessionLinkUsable(base, "org_other", now), false);
    assert.equal(
      isFirmSessionLinkUsable({ ...base, source: "LAWYER" }, "org_1", now),
      false,
    );
    assert.equal(
      isFirmSessionLinkUsable({ ...base, revokedAt: new Date(now - 10) }, "org_1", now),
      false,
    );
    assert.equal(
      isFirmSessionLinkUsable({ ...base, expiresAt: new Date(now - 10) }, "org_1", now),
      false,
    );
    assert.equal(
      isFirmSessionLinkUsable(
        { ...base, status: "IN_PROGRESS", intakePhase: "active", caseId: null },
        "org_1",
        now,
      ),
      true,
    );
  });
});

describe("document upload email & turn response contracts", () => {
  it("renders tailored document upload email copy and omits voice PIN when reusing a submitted intake", () => {
    const rendered = renderClientIntakeInviteEmail({
      firmName: "Acme Law LLP",
      intakeUrl: "https://lawstack.app/intake/tok_123",
      clientName: "Jane Doe",
      caseTitle: "Doe v. Northstar",
      attorneyEmail: "counsel@acmelaw.com",
      voicePhoneNumber: "+14155550199",
      voicePin: "482916",
      purpose: "document_upload",
      recipientEmail: "jane@example.com",
      siteUrl: "https://lawstack.app",
    });

    assert.match(rendered.subject, /Upload documents for Doe v\. Northstar/);
    assert.match(rendered.html, /Upload documents to your matter/);
    assert.match(rendered.html, /without starting a new intake/i);
    assert.match(rendered.text, /Upload documents: https:\/\/lawstack\.app\/intake\/tok_123/);
    assert.equal(rendered.html.includes("482916"), false);
    assert.equal(rendered.text.includes("482916"), false);
  });

  it("passes optional refreshed meta through buildPublicIntakeTurnResponse", () => {
    const withoutMeta = buildPublicIntakeTurnResponse({
      complete: false,
      nextQuestions: [],
      evidenceRequests: [],
      progress: 50,
      assistantMessage: "Got it.",
      spokenMessage: "Got it.",
      transcript: [],
    });
    assert.equal("meta" in withoutMeta, false);

    const withMeta = buildPublicIntakeTurnResponse({
      complete: true,
      nextQuestions: [],
      evidenceRequests: [],
      progress: 100,
      assistantMessage: "Thank you.",
      spokenMessage: "Thank you.",
      transcript: [],
      meta: { complete: true, documentUploadEnabled: true },
    });
    assert.deepEqual(withMeta.meta, { complete: true, documentUploadEnabled: true });
  });
});

describe("submitted intake reuse end-to-end wiring", () => {
  it("reuses submitted intakes in POST /api/client-intake-links unless forceNew is set", () => {
    const route = read("src/app/api/client-intake-links/route.ts");
    assert.match(route, /findReusableSubmittedIntakeForCase/);
    assert.match(route, /reusedSubmitted/);
    assert.match(route, /forceNew/);
    assert.match(route, /purpose:\s*reusedSubmitted\s*\?\s*"document_upload"\s*:\s*"intake"/);
  });

  it("allows emailing submitted intakes for uploads and renewing expiry via API", () => {
    const sendEmailRoute = read("src/app/api/client-intake-links/[linkId]/send-email/route.ts");
    assert.match(sendEmailRoute, /isDocumentUpload\s*=\s*link\.status\s*===\s*"COMPLETED"/);
    assert.match(sendEmailRoute, /computeRenewedIntakeExpiry/);
    assert.match(sendEmailRoute, /purpose:\s*isDocumentUpload\s*\?\s*"document_upload"\s*:\s*"intake"/);

    const linkRoute = read("src/app/api/client-intake-links/[linkId]/route.ts");
    assert.match(linkRoute, /renewExpiry/);
    assert.match(linkRoute, /computeRenewedIntakeExpiry/);
  });

  it("refreshes meta on standalone completion and scopes uploadedDocuments to clientIntakeLinkId", () => {
    const publicTurn = read("src/lib/client-intake/public-turn.ts");
    assert.match(publicTurn, /getClientIntakeLinkByToken\(link\.token\)/);
    assert.match(publicTurn, /completedMeta\s*=\s*await\s+getPublicIntakeMeta/);

    const service = read("src/lib/client-intake/service.ts");
    assert.match(service, /path:\s*\["clientIntakeLinkId"\]/);
    assert.match(service, /uploadedDocuments:/);
  });

  it("wires firm portal startNew option and reuse controls in client & attorney UIs", () => {
    const firmRoute = read("src/app/api/public/firm-intake/[slug]/route.ts");
    assert.match(firmRoute, /startNew/);
    assert.match(firmRoute, /forceNew:\s*startNew/);

    const flow = read("src/components/client-intake/public-intake-flow.tsx");
    assert.match(flow, /Copy upload link/);
    assert.match(flow, /Start a new intake/);
    assert.match(flow, /initialUploadedDocuments=/);

    const sharePanel = read("src/components/client-intake/client-intake-share-panel.tsx");
    assert.match(sharePanel, /isSubmittedIntakeLinkReusable/);
    assert.match(sharePanel, /Email upload link/);
    assert.match(sharePanel, /Copy upload link/);

    const inbox = read("src/components/client-intake/client-intake-inbox.tsx");
    assert.match(inbox, /isSubmittedIntakeLinkReusable/);
    assert.match(inbox, /Email upload link/);
    assert.match(inbox, /Copy upload link/);
  });

  it("auto-opens the upload panel when documents are requested and refreshes meta after upload", () => {
    const flow = read("src/components/client-intake/public-intake-flow.tsx");
    assert.match(flow, /assistantSuggestsUpload/);
    assert.match(flow, /evidenceNeeds\.length > 0 \|\| assistantSuggestsUpload/);
    assert.match(flow, /onUploaded=\{refreshMetaAfterUpload\}/);
    assert.match(flow, /onUploaded=\{onUploadRefresh\}/);
    assert.match(flow, /className=\{\s*uploadOpen\s*\?\s*"mb-3/);

    const uploader = read(
      "src/components/client-intake/public-intake-evidence-upload.tsx",
    );
    assert.match(uploader, /onUploaded\?: \(\) => void/);
    assert.match(uploader, /onUploaded\?\.\(\)/);
    assert.match(uploader, /\[token, onUploaded\]/);
  });
});
