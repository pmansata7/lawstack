import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { resolveCaseIntakeCaption } from "../src/lib/legal/case-caption.ts";

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

describe("case caption completion", () => {
  it("builds both sides from a partial plaintiff intake caption and opposing party", () => {
    const caption = resolveCaseIntakeCaption({
      title: "Jane Doe v.",
      opposingParty: "Acme Corp",
      clientName: "Jane Doe",
      partyRole: "PLAINTIFF",
    });

    assert.equal(caption.title, "Jane Doe v. Acme Corp");
    assert.equal(caption.plaintiff, "Jane Doe");
    assert.equal(caption.defendant, "Acme Corp");
    assert.equal(caption.opposingParty, "Acme Corp");
  });

  it("treats opposingParty as the plaintiff for defendant-role intakes", () => {
    const caption = resolveCaseIntakeCaption({
      title: "v. Jane Doe",
      opposingParty: "Acme Corp",
      clientName: "Jane Doe",
      partyRole: "DEFENDANT",
    });

    assert.equal(caption.title, "Acme Corp v. Jane Doe");
    assert.equal(caption.plaintiff, "Acme Corp");
    assert.equal(caption.defendant, "Jane Doe");
    assert.equal(caption.opposingParty, "Acme Corp");
  });

  it("does not promote the client's own name into the opposing side", () => {
    const caption = resolveCaseIntakeCaption({
      title: "v. Jane Doe",
      opposingParty: "Jane Doe",
      clientName: "Jane Doe",
      partyRole: "DEFENDANT",
    });

    assert.equal(caption.plaintiff, "");
    assert.equal(caption.defendant, "Jane Doe");
    assert.equal(caption.title, "Jane Doe");
  });

  it("moves a misassigned client name to the correct side for defendant intakes", () => {
    const caption = resolveCaseIntakeCaption({
      title: "Jane Doe v.",
      opposingParty: "Acme Corp",
      clientName: "Jane Doe",
      partyRole: "DEFENDANT",
    });

    assert.equal(caption.title, "Acme Corp v. Jane Doe");
    assert.equal(caption.plaintiff, "Acme Corp");
    assert.equal(caption.defendant, "Jane Doe");
  });

  it("promotes a full opposing party when the title only names the client", () => {
    const caption = resolveCaseIntakeCaption({
      title: "Jane Doe",
      opposingParty: "Acme Corp",
      clientName: "Jane Doe",
      partyRole: "PLAINTIFF",
    });

    assert.equal(caption.title, "Jane Doe v. Acme Corp");
    assert.equal(caption.plaintiff, "Jane Doe");
    assert.equal(caption.defendant, "Acme Corp");
  });
});

describe("case caption completion wiring", () => {
  it("re-extracts the case prefill on completion when a party is missing", () => {
    const service = read("src/lib/client-intake/service.ts");
    assert.match(service, /function ensureCompletePrefillCaption/);
    assert.match(
      service,
      /if \(complete && isClientPartyIntakeKind\(link\.kind\)\) \{\s*prefill = await ensureCompletePrefillCaption/,
    );
    assert.match(service, /if \(current\.plaintiff && current\.defendant\)/);
  });

  it("asks defendant-role intakes for the opposing party name", () => {
    const requirements = read("src/lib/legal/intake-requirements.ts");
    const defendantCatalog = requirements.slice(
      requirements.indexOf("export function getDefendantIntakeQuestions"),
    );
    assert.match(defendantCatalog, /id: "opposing_identity"/);
  });

  it("finalizes provisional upload matters with a complete caption", () => {
    const complete = read("src/lib/client-intake/complete.ts");
    assert.match(complete, /existingCase = await prisma\.case\.findUnique/);
    assert.match(complete, /title: caption\.title/);
    assert.match(complete, /opposingParty:\s*caption\.opposingParty \|\| usablePrefill\?\.opposingParty/);
  });
});
