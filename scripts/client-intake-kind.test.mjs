import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  CLIENT_INTAKE_KINDS,
  intakeKindContactLabel,
  intakeKindLabel,
  intakeKindPromptGuidance,
  isClientIntakeKind,
  isWitnessIntakeKind,
  usesStandaloneConversation,
} from "../src/lib/client-intake/intake-kind.ts";
import { formatIntakeContactFact } from "../src/lib/client-intake/contact.ts";

const root = process.cwd();
const read = (rel) => readFileSync(path.join(root, rel), "utf8");

describe("client intake kinds", () => {
  it("exposes client, witness, and other participant kinds with labels", () => {
    assert.ok(CLIENT_INTAKE_KINDS.includes("CLIENT"));
    assert.ok(CLIENT_INTAKE_KINDS.includes("WITNESS"));
    assert.equal(isClientIntakeKind("WITNESS"), true);
    assert.equal(isClientIntakeKind("NOT_A_KIND"), false);
    assert.equal(intakeKindLabel.WITNESS, "Witness");
    assert.equal(isWitnessIntakeKind("WITNESS"), true);
    assert.equal(isWitnessIntakeKind("EXPERT"), true);
    assert.equal(isWitnessIntakeKind("CLIENT"), false);
  });

  it("runs non-client intakes in their own conversation while client intakes use the case session", () => {
    assert.equal(usesStandaloneConversation("CLIENT"), false);
    assert.equal(usesStandaloneConversation("WITNESS"), true);
    assert.equal(usesStandaloneConversation("CO_CLIENT"), true);
    assert.equal(intakeKindPromptGuidance("CLIENT"), "");
    assert.match(intakeKindPromptGuidance("WITNESS"), /witness \(not the client\)/);
  });

  it("formats contact facts with the intake kind label", () => {
    const contact = {
      clientName: "Alex Johnson",
      clientEmail: "alex@example.com",
      clientPhone: "555-0100",
    };
    assert.equal(
      formatIntakeContactFact(contact, "WITNESS"),
      "Witness contact details — Name: Alex Johnson · Email: alex@example.com · Phone: 555-0100",
    );
    assert.equal(
      formatIntakeContactFact(contact),
      `${intakeKindContactLabel.CLIENT} — Name: Alex Johnson · Email: alex@example.com · Phone: 555-0100`,
    );
    assert.equal(formatIntakeContactFact({}, "WITNESS"), null);
  });
});

describe("client intake kind wiring", () => {
  it("persists kind on client intake links with a migration", () => {
    const schema = read("prisma/schema.prisma");
    assert.match(schema, /enum ClientIntakeKind/);
    assert.match(schema, /kind\s+ClientIntakeKind\s+@default\(CLIENT\)/);

    const migration = read(
      "prisma/migrations/20261231170000_client_intake_kind/migration.sql",
    );
    assert.match(migration, /CREATE TYPE "ClientIntakeKind" AS ENUM/);
    assert.match(migration, /ADD COLUMN "kind" "ClientIntakeKind" NOT NULL DEFAULT 'CLIENT'/);
  });

  it("lets the lawyer pick an intake kind and always links separate intakes to the same case", () => {
    const panel = read("src/components/client-intake/client-intake-share-panel.tsx");
    assert.match(panel, /Intake kind/);
    assert.match(panel, /CLIENT_INTAKE_KINDS/);
    assert.match(panel, /caseId: caseId \?\? null/);
    assert.match(panel, /kind,/);
    assert.match(panel, /linked to/);
    assert.match(panel, /same matter/);
  });

  it("accepts kind in the links API and scopes dedupe per kind", () => {
    const route = read("src/app/api/client-intake-links/route.ts");
    assert.match(route, /kind:\s*z\.enum\(CLIENT_INTAKE_KINDS\)/);
    assert.match(route, /const kind: ClientIntakeKind = parsed\.data\.kind \?\? "CLIENT"/);
    assert.match(route, /findActiveLawyerIntakeInvite\(\{[\s\S]*?kind,/);
    assert.match(route, /findReusableSubmittedIntakeForCase\(\{[\s\S]*?kind,/);
    assert.match(route, /kind,\s*label,/);
  });

  it("attaches submitted witness and other intakes to the same case", () => {
    const complete = read("src/lib/client-intake/complete.ts");
    assert.match(complete, /formatIntakeContactFact\(link, link\.kind\)/);
    assert.match(complete, /isWitnessIntakeKind\(link\.kind\)/);
    assert.match(complete, /prisma\.witness\.create/);
    assert.match(complete, /applyFactsIntakeSuggestion\(link\.caseId/);

    const service = read("src/lib/client-intake/service.ts");
    assert.match(service, /usesStandaloneConversation\(link\.kind\)/);
    assert.match(service, /intakeKind: withPin\.kind/);
  });

  it("surfaces intake kind in the inbox and public intake header", () => {
    const inbox = read("src/components/client-intake/client-intake-inbox.tsx");
    assert.match(inbox, /intakeKindLabel\[link\.kind\]/);

    const inboxLinks = read("src/lib/client-intake/inbox-links.ts");
    assert.match(inboxLinks, /kind: ClientIntakeKind/);
    assert.match(inboxLinks, /kind: link\.kind/);
  });
});
