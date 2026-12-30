/** Matches `prisma/migrations/*_baseline` — existing prod DBs need this marked applied once. */
export const BASELINE_MIGRATION = "20261012172737_baseline";

/**
 * Prisma migrations whose DDL was already applied by `supabase/migrations/*.sql`
 * before `prisma migrate deploy` ran, leaving a P3009 failed record in `_prisma_migrations`.
 * Safe to mark `--applied` once when `prisma migrate deploy` reports P3009 for them.
 */
export const SUPABASE_APPLIED_PRISMA_MIGRATIONS = [
  "20261224120000_add_client_intake_links",
  "20261228120000_client_intake_client_email",
  "20261230120000_platform_cartesia_api_key",
];

/** True when `prisma migrate deploy` failed because the DB has schema but no migration history. */
export function shouldResolveBaselineOnDeployFailure(output) {
  return String(output).includes("P3005");
}

/**
 * Returns the migration name when `prisma migrate deploy` fails with P3009 on a
 * known migration already applied via `supabase/migrations/*.sql`.
 */
export function getFailedMigrationToResolveAsApplied(output) {
  const text = String(output);
  const recoverable =
    text.includes("P3009") ||
    (text.includes("P3018") && text.includes("already exists"));
  if (!recoverable) {
    return null;
  }
  return (
    SUPABASE_APPLIED_PRISMA_MIGRATIONS.find((name) => text.includes(name)) ??
    null
  );
}
