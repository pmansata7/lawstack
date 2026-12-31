import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it } from "node:test";
import {
  hasExplicitOrgAiRouting,
  hasPlatformAiCredentials,
  hasPlatformCredentialsForProvider,
  resolvePlatformAiConfig,
} from "../src/lib/ai/provider.ts";

describe("platform AI credentials and routing", () => {
  it("checks provider platform env credentials accurately and ignores OPENAI_API_KEY", () => {
    assert.equal(
      hasPlatformCredentialsForProvider("openai", { OPENAI_API_KEY: "sk-123" }),
      false,
    );
    assert.equal(
      hasPlatformCredentialsForProvider("openrouter", {
        OPENROUTER_API_KEY: "sk-or-123",
      }),
      true,
    );
    assert.equal(
      hasPlatformCredentialsForProvider("openrouter", {
        OPENROUTER_API_KEY: "   ",
      }),
      false,
    );
    assert.equal(
      hasPlatformCredentialsForProvider("anthropic", {
        ANTHROPIC_API_KEY: "sk-ant-123",
      }),
      true,
    );
    assert.equal(
      hasPlatformCredentialsForProvider("bedrock", {
        AWS_ACCESS_KEY_ID: "AKIA...",
      }),
      false,
    );
    assert.equal(
      hasPlatformCredentialsForProvider("bedrock", {
        AWS_ACCESS_KEY_ID: "AKIA...",
        AWS_SECRET_ACCESS_KEY: "secret",
      }),
      true,
    );
  });

  it("ignores legacy ai_settings rows with provider=openai so platform AI_PROVIDER wins", () => {
    const ts = new Date("2026-10-12T00:00:00.000Z");
    const legacyRow = {
      provider: "openai",
      model: "gpt-4o",
      analysisModel: null,
      draftingModel: null,
      temperature: 0.7,
      createdAt: ts,
      updatedAt: new Date("2026-12-20T00:00:00.000Z"),
    };

    assert.equal(hasExplicitOrgAiRouting(legacyRow), false);

    const resolved = resolvePlatformAiConfig({
      orgRouting: legacyRow,
      env: {
        AI_PROVIDER: "openrouter",
        AI_MODEL: "anthropic/claude-opus-5.5",
        OPENROUTER_API_KEY: "sk-or-platform",
        OPENAI_API_KEY: "sk-openai-ignored",
      },
    });

    assert.deepEqual(resolved, {
      provider: "openrouter",
      model: "anthropic/claude-opus-5.5",
      temperature: 0.7,
      usedOrgRouting: false,
    });
  });

  it("honors explicit Super Admin org model routing using platform env keys", () => {
    const explicitRow = {
      provider: "anthropic",
      model: "claude-sonnet-4-20250514",
      analysisModel: "claude-3-opus-20240229",
      draftingModel: "claude-3-5-sonnet-20241022",
      temperature: 0.3,
      createdAt: new Date("2026-12-25T10:00:00.000Z"),
      updatedAt: new Date("2026-12-25T10:00:05.000Z"),
    };

    assert.equal(hasExplicitOrgAiRouting(explicitRow), true);

    const env = {
      AI_PROVIDER: "openrouter",
      OPENROUTER_API_KEY: "sk-or-platform",
      ANTHROPIC_API_KEY: "sk-anthropic",
    };

    assert.deepEqual(
      resolvePlatformAiConfig({ orgRouting: explicitRow, task: "analysis", env }),
      {
        provider: "anthropic",
        model: "claude-3-opus-20240229",
        temperature: 0.3,
        usedOrgRouting: true,
      },
    );

    assert.deepEqual(
      resolvePlatformAiConfig({ orgRouting: explicitRow, task: "drafting", env }),
      {
        provider: "anthropic",
        model: "claude-3-5-sonnet-20241022",
        temperature: 0.3,
        usedOrgRouting: true,
      },
    );
  });

  it("falls back to platform default when routed org provider lacks a platform env key", () => {
    const explicitRow = {
      provider: "anthropic",
      model: "claude-sonnet-4-20250514",
      analysisModel: null,
      draftingModel: null,
      temperature: 0.4,
      createdAt: new Date("2026-12-25T10:00:00.000Z"),
      updatedAt: new Date("2026-12-25T10:00:05.000Z"),
    };

    const resolved = resolvePlatformAiConfig({
      orgRouting: explicitRow,
      env: {
        AI_PROVIDER: "openrouter",
        OPENROUTER_API_KEY: "sk-or-platform",
      },
    });

    assert.deepEqual(resolved, {
      provider: "openrouter",
      model: "anthropic/claude-opus-5.5",
      temperature: 0.4,
      usedOrgRouting: false,
    });
  });

  it("returns null / false when no active platform credentials are configured (even with OPENAI_API_KEY)", () => {
    assert.equal(hasPlatformAiCredentials({}), false);
    assert.equal(hasPlatformAiCredentials({ OPENAI_API_KEY: "sk-openai" }), false);
    assert.equal(resolvePlatformAiConfig({ env: {} }), null);
    assert.equal(
      resolvePlatformAiConfig({ env: { AI_PROVIDER: "openai", OPENAI_API_KEY: "sk-openai" } }),
      null,
    );
  });
});

describe("Granola per-user isolation and pure platform keys invariants", () => {
  const root = process.cwd();

  it("scopes Granola notes and import routes strictly to per-user keys", () => {
    const notesRoute = readFileSync(
      resolve(root, "src/app/api/integrations/granola/notes/route.ts"),
      "utf-8",
    );
    const importRoute = readFileSync(
      resolve(root, "src/app/api/cases/[id]/transcripts/import/route.ts"),
      "utf-8",
    );

    assert.match(notesRoute, /getUserGranolaApiKey\(session\.id\)/);
    assert.doesNotMatch(notesRoute, /GRANOLA_API_KEY/);
    assert.doesNotMatch(notesRoute, /aiSetting/);

    assert.match(importRoute, /getUserGranolaApiKey\(session\.id\)/);
    assert.doesNotMatch(importRoute, /GRANOLA_API_KEY/);
    assert.doesNotMatch(importRoute, /aiSetting/);
  });

  it("keeps Super Admin panel free of Granola and per-org API key inputs", () => {
    const adminPanel = readFileSync(
      resolve(root, "src/components/admin/admin-api-keys-panel.tsx"),
      "utf-8",
    );
    const adminLib = readFileSync(
      resolve(root, "src/lib/admin/ai-settings-admin.ts"),
      "utf-8",
    );

    assert.doesNotMatch(adminPanel, /GRANOLA_API_KEY/);
    assert.doesNotMatch(adminPanel, /granolaApiKey/);
    assert.doesNotMatch(adminPanel, /Provider API Key/);
    assert.doesNotMatch(adminLib, /granolaApiKey/);
    assert.doesNotMatch(adminLib, /apiKey/);
  });

  it("protects user_integrations with strict per-user RLS policies", () => {
    const rls = readFileSync(resolve(root, "supabase/rls-policies.sql"), "utf-8");
    assert.match(rls, /ALTER TABLE user_integrations ENABLE ROW LEVEL SECURITY/);
    assert.match(rls, /users_can_read_own_integrations/);
    assert.match(rls, /user_id = auth\.uid\(\)::text/);
  });
});
