import {
  BASELINE_MIGRATION,
  MIGRATE_RECOVERY_MAX_PASSES,
  getFailedMigrationToResolveAsApplied,
  shouldResolveBaselineOnDeployFailure,
} from "./vercel-build-helpers.mjs";

/**
 * @param {(command: string, args: string[], opts: { inherit: boolean }) => { status: number | null, stdout?: string, stderr?: string }} run
 * @param {{ logPrefix: string }} options
 */
export function runMigrateDeployWithRecovery(run, { logPrefix }) {
  for (let pass = 0; pass < MIGRATE_RECOVERY_MAX_PASSES; pass++) {
    const result = run("npx", ["prisma", "migrate", "deploy"], { inherit: false });
    if (result.status === 0) {
      return;
    }

    const output = `${result.stdout ?? ""}\n${result.stderr ?? ""}`;
    if (shouldResolveBaselineOnDeployFailure(output)) {
      console.warn(
        `${logPrefix} P3005: marking baseline "${BASELINE_MIGRATION}" as applied, then retrying.`,
      );
      run("npx", ["prisma", "migrate", "resolve", "--applied", BASELINE_MIGRATION], {
        inherit: false,
      });
      continue;
    }

    const failedMigration = getFailedMigrationToResolveAsApplied(output);
    if (failedMigration) {
      console.warn(
        `${logPrefix} "${failedMigration}" DDL already exists in production (Supabase-first race). ` +
          `Marking it as applied, then retrying deploy.`,
      );
      run("npx", ["prisma", "migrate", "resolve", "--applied", failedMigration], {
        inherit: false,
      });
      continue;
    }

    if (result.stderr) process.stderr.write(result.stderr);
    if (result.stdout) process.stdout.write(result.stdout);
    process.exit(result.status ?? 1);
  }

  console.error(`${logPrefix} migrate deploy recovery exceeded ${MIGRATE_RECOVERY_MAX_PASSES} passes.`);
  process.exit(1);
}