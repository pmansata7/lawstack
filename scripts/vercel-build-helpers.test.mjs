import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
  BASELINE_MIGRATION,
  SUPABASE_APPLIED_PRISMA_MIGRATIONS,
  getFailedMigrationToResolveAsApplied,
  shouldResolveBaselineOnDeployFailure,
} from "./vercel-build-helpers.mjs";

describe("shouldResolveBaselineOnDeployFailure", () => {
  it("detects Prisma P3005 in CLI output", () => {
    const sample = `Error: P3005
The database schema is not empty.`;
    assert.equal(shouldResolveBaselineOnDeployFailure(sample), true);
  });

  it("ignores unrelated deploy failures", () => {
    assert.equal(shouldResolveBaselineOnDeployFailure("Error: P1001"), false);
  });
});

describe("getFailedMigrationToResolveAsApplied", () => {
  it("detects P3009 on the Supabase-applied client_email migration", () => {
    const sample = `Error: P3009
The \`20261228120000_client_intake_client_email\` migration started at 2026-12-28 03:40:09.627436 UTC failed`;
    assert.equal(
      getFailedMigrationToResolveAsApplied(sample),
      "20261228120000_client_intake_client_email",
    );
  });

  it("detects P3009 on the Supabase-applied client_intake_links migration", () => {
    const sample = `Error: P3009
migrate found failed migrations in the target database, new migrations will not be applied.
The \`20261224120000_add_client_intake_links\` migration started at 2026-12-24 11:49:10.883725 UTC failed`;
    assert.equal(
      getFailedMigrationToResolveAsApplied(sample),
      "20261224120000_add_client_intake_links",
    );
  });

  it("ignores P3009 on unknown failed migrations", () => {
    const sample = `Error: P3009
The \`20990101000000_unknown_migration\` migration failed`;
    assert.equal(getFailedMigrationToResolveAsApplied(sample), null);
  });

  it("ignores unrelated Prisma failures", () => {
    assert.equal(
      getFailedMigrationToResolveAsApplied(
        "Error: P1001 20261224120000_add_client_intake_links",
      ),
      null,
    );
  });

  it("ignores P3018 without an already-exists DDL conflict", () => {
    const sample = `Error: P3018
Migration name: 20261230120000_platform_cartesia_api_key
Database error:
ERROR: permission denied for table platform_ai_config`;
    assert.equal(getFailedMigrationToResolveAsApplied(sample), null);
  });

  it("ignores P3018 already-exists for migrations outside the allowlist", () => {
    const sample = `Error: P3018
Migration name: 20990101000000_unknown_migration
Database error:
ERROR: column "foo" of relation "bar" already exists`;
    assert.equal(getFailedMigrationToResolveAsApplied(sample), null);
  });

  it("detects P3018 when Supabase DDL already applied (integrations admin)", () => {
    const sample = `Error: P3018
Migration name: 20261230140000_platform_integrations_admin
Database error:
ERROR: column "intake_voice_provider" of relation "platform_ai_config" already exists`;
    assert.equal(
      getFailedMigrationToResolveAsApplied(sample),
      "20261230140000_platform_integrations_admin",
    );
  });

  it("detects P3018 when Supabase DDL already applied (cartesia column)", () => {
    const sample = `Error: P3018
Migration name: 20261230120000_platform_cartesia_api_key
Database error:
ERROR: column "cartesia_api_key" of relation "platform_ai_config" already exists`;
    assert.equal(
      getFailedMigrationToResolveAsApplied(sample),
      "20261230120000_platform_cartesia_api_key",
    );
  });
});

describe("BASELINE_MIGRATION", () => {
  it("matches the baseline migration folder under prisma/migrations", () => {
    const migrationDir = join(
      process.cwd(),
      "prisma",
      "migrations",
      BASELINE_MIGRATION,
    );
    assert.ok(
      existsSync(join(migrationDir, "migration.sql")),
      `expected ${migrationDir}/migration.sql`,
    );
  });
});

describe("SUPABASE_APPLIED_PRISMA_MIGRATIONS", () => {
  it("lists existing migration folders under prisma/migrations", () => {
    for (const migration of SUPABASE_APPLIED_PRISMA_MIGRATIONS) {
      const migrationDir = join(process.cwd(), "prisma", "migrations", migration);
      assert.ok(
        existsSync(join(migrationDir, "migration.sql")),
        `expected ${migrationDir}/migration.sql`,
      );
    }
  });
});
