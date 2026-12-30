import { spawnSync } from "node:child_process";
import { ensurePrismaEnv } from "./ensure-prisma-env.mjs";
import { runMigrateDeployWithRecovery } from "./prisma-migrate-deploy-recovery.mjs";

ensurePrismaEnv();

const hasDatabase = Boolean(process.env.DATABASE_URL?.trim());
const hasDirect = Boolean(process.env.DIRECT_URL?.trim());

if (!hasDatabase && !hasDirect) {
  console.error(
    "[vercel-build] Missing DATABASE_URL and DIRECT_URL. Add DATABASE_URL and/or DIRECT_URL to the Vercel Preview environment (Project Settings → Environment Variables).",
  );
  process.exit(1);
}

function run(command, args, { inherit = true } = {}) {
  const result = spawnSync(command, args, {
    stdio: inherit ? "inherit" : "pipe",
    env: process.env,
    encoding: inherit ? undefined : "utf-8",
  });
  if (result.error) {
    console.error(result.error);
    process.exit(1);
  }
  if (!inherit) {
    if (result.stdout) process.stdout.write(result.stdout);
    if (result.stderr) process.stderr.write(result.stderr);
  }
  return result;
}

if (process.env.VERCEL_ENV === "production") {
  runMigrateDeployWithRecovery(run, { logPrefix: "[vercel-build]" });
}

const build = run("npx", ["next", "build"]);
if (build.status !== 0) {
  process.exit(build.status ?? 1);
}
