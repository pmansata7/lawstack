import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { normalizeRuntimeDatabaseUrl } from "../src/lib/prisma/database-url.ts";

describe("Prisma PgBouncer connection pooling", () => {
  it("defaults to connection_limit=5 on Vercel for Supabase pooler URLs", () => {
    const prevVercel = process.env.VERCEL;
    process.env.VERCEL = "1";
    try {
      const normalized = normalizeRuntimeDatabaseUrl(
        "postgresql://postgres.ref:pw@aws-0-us-west-1.pooler.supabase.com:6543/postgres",
      );
      const parsed = new URL(normalized);
      assert.equal(parsed.searchParams.get("pgbouncer"), "true");
      assert.equal(parsed.searchParams.get("connection_limit"), "5");
    } finally {
      if (prevVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = prevVercel;
    }
  });

  it("preserves explicit connection_limit when provided in DATABASE_URL", () => {
    const prevVercel = process.env.VERCEL;
    process.env.VERCEL = "1";
    try {
      const normalized = normalizeRuntimeDatabaseUrl(
        "postgresql://postgres.ref:pw@aws-0-us-west-1.pooler.supabase.com:6543/postgres?connection_limit=8",
      );
      const parsed = new URL(normalized);
      assert.equal(parsed.searchParams.get("pgbouncer"), "true");
      assert.equal(parsed.searchParams.get("connection_limit"), "8");
    } finally {
      if (prevVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = prevVercel;
    }
  });

  it("defaults to connection_limit=5 on AWS Lambda for pooler URLs", () => {
    const prevVercel = process.env.VERCEL;
    const prevLambda = process.env.AWS_LAMBDA_FUNCTION_NAME;
    delete process.env.VERCEL;
    process.env.AWS_LAMBDA_FUNCTION_NAME = "lawstack-fn";
    try {
      const normalized = normalizeRuntimeDatabaseUrl(
        "postgresql://postgres.ref:pw@aws-0-us-west-1.pooler.supabase.com:6543/postgres",
      );
      const parsed = new URL(normalized);
      assert.equal(parsed.searchParams.get("pgbouncer"), "true");
      assert.equal(parsed.searchParams.get("connection_limit"), "5");
    } finally {
      if (prevVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = prevVercel;
      if (prevLambda === undefined) delete process.env.AWS_LAMBDA_FUNCTION_NAME;
      else process.env.AWS_LAMBDA_FUNCTION_NAME = prevLambda;
    }
  });

  it("leaves non-pooler direct Postgres URLs unchanged and handles malformed URLs safely", () => {
    const prevVercel = process.env.VERCEL;
    process.env.VERCEL = "1";
    try {
      const direct = "postgresql://postgres:pw@db.example.com:5432/postgres";
      assert.equal(normalizeRuntimeDatabaseUrl(direct), direct);
      assert.equal(normalizeRuntimeDatabaseUrl("not-a-valid-url"), "not-a-valid-url");
    } finally {
      if (prevVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = prevVercel;
    }
  });
});

describe("Zero-SDK AI provider config split & lazy SDK imports", () => {
  const providerConfig = readFileSync(
    new URL("../src/lib/ai/provider-config.ts", import.meta.url),
    "utf8",
  );
  const provider = readFileSync(
    new URL("../src/lib/ai/provider.ts", import.meta.url),
    "utf8",
  );

  it("provider-config.ts has zero AI SDK imports", () => {
    assert.doesNotMatch(providerConfig, /from\s+["']openai["']/);
    assert.doesNotMatch(providerConfig, /from\s+["']@anthropic-ai\/sdk["']/);
    assert.doesNotMatch(providerConfig, /@aws-sdk\//);
  });

  it("provider.ts lazy-loads AI SDKs via dynamic import instead of static value imports", () => {
    assert.doesNotMatch(provider, /^import\s+OpenAI\s+from\s+["']openai["']/m);
    assert.doesNotMatch(
      provider,
      /^import\s+Anthropic\s+from\s+["']@anthropic-ai\/sdk["']/m,
    );
    assert.match(provider, /import\("openai"\)/);
    assert.match(provider, /import\("@anthropic-ai\/sdk"\)/);
    assert.match(provider, /import\("@aws-sdk\/client-bedrock-runtime"\)/);
  });

  it("non-AI runtime callers import from provider-config instead of provider", () => {
    for (const relPath of [
      "../src/lib/workspace/ai-summary.ts",
      "../src/lib/onboarding/workspace-onboarding.ts",
      "../src/app/api/settings/ai/route.ts",
      "../src/lib/admin/ai-settings-admin.ts",
    ]) {
      const content = readFileSync(new URL(relPath, import.meta.url), "utf8");
      assert.doesNotMatch(content, /from\s+["']@\/lib\/ai\/provider["']/);
      assert.match(content, /from\s+["']@\/lib\/ai\/provider-config["']/);
    }
  });
});

describe("Platform AI config TTL cache & composite index migrations", () => {
  it("platform-config.ts caches DB reads with TTL and exports cache seed/invalidation", () => {
    const src = readFileSync(
      new URL("../src/lib/ai/platform-config.ts", import.meta.url),
      "utf8",
    );
    assert.match(src, /PLATFORM_CONFIG_CACHE_TTL_MS/);
    assert.match(src, /export function invalidatePlatformAiConfigCache/);
    assert.match(src, /export function seedPlatformAiConfigCache/);
  });

  it("both Prisma and Supabase composite index migrations are idempotent", () => {
    const prismaSql = readFileSync(
      new URL(
        "../prisma/migrations/20261229060000_perf_composite_indexes/migration.sql",
        import.meta.url,
      ),
      "utf8",
    );
    const supabaseSql = readFileSync(
      new URL(
        "../supabase/migrations/20261229060000_perf_composite_indexes.sql",
        import.meta.url,
      ),
      "utf8",
    );

    for (const sql of [prismaSql, supabaseSql]) {
      assert.match(sql, /CREATE INDEX IF NOT EXISTS.*collaborations_user_id_case_id_idx/i);
      assert.match(sql, /CREATE INDEX IF NOT EXISTS.*cases_organization_id_updated_at_idx/i);
      assert.match(sql, /CREATE INDEX IF NOT EXISTS.*facts_case_id_created_at_idx/i);
      assert.match(sql, /CREATE INDEX IF NOT EXISTS.*evidence_case_id_created_at_idx/i);
      assert.match(sql, /CREATE INDEX IF NOT EXISTS.*timeline_entries_case_id_date_idx/i);
    }
  });
});
