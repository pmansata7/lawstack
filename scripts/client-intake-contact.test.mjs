import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  formatClientContactFact,
  hasRequiredClientContact,
  validateClientIntakeContact,
} from "../src/lib/client-intake/contact.ts";
import { renderClientIntakeCompletedEmail } from "../src/lib/email/templates.ts";

const root = process.cwd();
const read = (rel) => readFileSync(path.join(root, rel), "utf8");

describe("client intake contact validation", () => {
  it("normalizes valid name, email, and phone values", () => {
    const res = validateClientIntakeContact({
      name: "  Priya   Sharma ",
      email: "  Priya.Sharma@Example.COM ",
      phone: " +1 (408) 555-0192 ",
    });
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.deepEqual(res.contact, {
        name: "Priya Sharma",
        email: "priya.sharma@example.com",
        phone: "+1 (408) 555-0192",
      });
    }
  });

  it("rejects missing or invalid name, email, or phone with per-field errors", () => {
    const empty = validateClientIntakeContact({ name: "", email: "", phone: "" });
    assert.equal(empty.ok, false);
    if (!empty.ok) {
      assert.ok(empty.fieldErrors.name);
      assert.ok(empty.fieldErrors.email);
      assert.ok(empty.fieldErrors.phone);
    }

    const badEmail = validateClientIntakeContact({
      name: "Jane Doe",
      email: "not-an-email",
      phone: "408-555-0192",
    });
    assert.equal(badEmail.ok, false);
    if (!badEmail.ok) {
      assert.ok(badEmail.fieldErrors.email);
      assert.equal(badEmail.fieldErrors.name, undefined);
      assert.equal(badEmail.fieldErrors.phone, undefined);
    }

    const shortPhone = validateClientIntakeContact({
      name: "Jane Doe",
      email: "jane@example.com",
      phone: "12345",
    });
    assert.equal(shortPhone.ok, false);
    if (!shortPhone.ok) {
      assert.ok(shortPhone.fieldErrors.phone);
    }
  });

  it("checks hasRequiredClientContact across partial and complete links", () => {
    assert.equal(
      hasRequiredClientContact({
        clientName: "Jane Doe",
        clientEmail: "jane@example.com",
        clientPhone: null,
      }),
      false,
    );
    assert.equal(
      hasRequiredClientContact({
        clientName: "Jane Doe",
        clientEmail: "jane@example.com",
        clientPhone: "(408) 555-0192",
      }),
      true,
    );
  });

  it("formats contact details as a structured case fact", () => {
    assert.equal(
      formatClientContactFact({
        clientName: "Jane Doe",
        clientEmail: "jane@example.com",
        clientPhone: "(408) 555-0192",
      }),
      "Client contact details — Name: Jane Doe · Email: jane@example.com · Phone: (408) 555-0192",
    );
    assert.equal(formatClientContactFact({}), null);
  });
});

describe("client intake contact end-to-end contracts", () => {
  it("enforces contact details in public intake API route (PATCH + POST gate)", () => {
    const route = read("src/app/api/public/intake/[token]/route.ts");
    assert.match(route, /export async function PATCH\(/);
    assert.match(route, /validateClientIntakeContact/);
    assert.match(route, /savePublicIntakeContact/);
    assert.match(route, /hasRequiredClientContact\(activeLink\)/);
    assert.match(route, /CONTACT_REQUIRED/);
  });

  it("gates public intake UI on contactComplete and surfaces contact fields in inbox", () => {
    const flow = read("src/components/client-intake/public-intake-flow.tsx");
    const hook = read("src/components/client-intake/use-public-intake.ts");
    const inbox = read("src/components/client-intake/client-intake-inbox.tsx");
    const inboxLinks = read("src/lib/client-intake/inbox-links.ts");

    assert.match(flow, /PublicIntakeContactForm/);
    assert.match(flow, /showContactStep/);
    assert.match(hook, /saveContact/);
    assert.match(hook, /CONTACT_REQUIRED/);
    assert.match(inbox, /link\.clientName/);
    assert.match(inbox, /link\.clientPhone/);
    assert.match(inboxLinks, /clientName:\s*true/);
    assert.match(inboxLinks, /clientPhone:\s*true/);
  });

  it("renders client name, email, and phone in attorney completion emails (escaped)", () => {
    const rendered = renderClientIntakeCompletedEmail({
      caseId: "case_123",
      caseTitle: "Sharma v. Northstar Logistics",
      clientName: "Priya <Sharma>",
      clientEmail: "priya@example.com",
      clientPhone: "+1 (408) 555-0192",
      firmName: "Acme Law LLP",
      factsCount: 4,
      timelineCount: 2,
      witnessesCount: 1,
      damagesCount: 1,
      evidenceRequests: ["Signed MSA"],
      recipientEmail: "attorney@acmelaw.com",
      siteUrl: "https://lawstack.app",
    });

    assert.ok(rendered.html.includes("Priya &lt;Sharma&gt;"));
    assert.ok(rendered.html.includes("priya@example.com"));
    assert.ok(rendered.html.includes("+1 (408) 555-0192"));
    assert.ok(rendered.text.includes("Client: Priya <Sharma>"));
    assert.ok(rendered.text.includes("Email: priya@example.com"));
    assert.ok(rendered.text.includes("Phone: +1 (408) 555-0192"));
  });

  it("includes idempotent Prisma and Supabase migrations for client_name and client_phone", () => {
    const prismaSqlPath = path.join(
      root,
      "prisma/migrations/20261230180000_client_intake_contact_details/migration.sql",
    );
    const supabaseSqlPath = path.join(
      root,
      "supabase/migrations/20261230180000_client_intake_contact_details.sql",
    );
    assert.equal(existsSync(prismaSqlPath), true);
    assert.equal(existsSync(supabaseSqlPath), true);
    const prismaSql = readFileSync(prismaSqlPath, "utf8");
    const supabaseSql = readFileSync(supabaseSqlPath, "utf8");
    assert.match(prismaSql, /ADD COLUMN IF NOT EXISTS "client_name" TEXT/);
    assert.match(prismaSql, /ADD COLUMN IF NOT EXISTS "client_phone" TEXT/);
    assert.match(supabaseSql, /ADD COLUMN IF NOT EXISTS client_name TEXT/);
    assert.match(supabaseSql, /ADD COLUMN IF NOT EXISTS client_phone TEXT/);
  });
});
