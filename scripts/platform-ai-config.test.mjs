import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  decryptSecret,
  encryptSecret,
  isEncryptedSecret,
} from "../src/lib/security/secret-crypto.ts";
import {
  mergePlatformAiConfig,
  resolveEffectiveAiSelection,
} from "../src/lib/ai/platform-config-core.ts";

describe("secret-crypto AES-256-GCM helpers", () => {
  const secrets = ["primary-encryption-secret", "fallback-service-role-key"];

  it("encrypts and decrypts secrets cleanly with random IVs", () => {
    const first = encryptSecret("sk-test-123456", { secrets });
    const second = encryptSecret("sk-test-123456", { secrets });

    assert.ok(first && second);
    assert.equal(isEncryptedSecret(first), true);
    assert.notEqual(first, second);
    assert.equal(first.includes("sk-test-123456"), false);

    assert.equal(decryptSecret(first, { secrets }), "sk-test-123456");
    assert.equal(decryptSecret(second, { secrets }), "sk-test-123456");
  });

  it("is idempotent on already-encrypted values and backward-compatible with legacy plaintext", () => {
    const encrypted = encryptSecret("grn_live_abc", { secrets });
    assert.equal(encryptSecret(encrypted, { secrets }), encrypted);
    assert.equal(decryptSecret("sk-legacy-plaintext", { secrets }), "sk-legacy-plaintext");
    assert.equal(decryptSecret("   ", { secrets }), null);
    assert.equal(encryptSecret("   ", { secrets }), null);
  });

  it("supports seamless secret introduction by trying fallback candidate secrets", () => {
    const encryptedWithOldSecret = encryptSecret("sk-ant-old", {
      secrets: ["fallback-service-role-key"],
    });
    assert.equal(
      decryptSecret(encryptedWithOldSecret, { secrets }),
      "sk-ant-old",
    );
  });

  it("returns null for tampered ciphertext or unknown secret", () => {
    const encrypted = encryptSecret("sk-secret", { secrets: ["only-secret"] });
    assert.ok(encrypted);
    assert.equal(
      decryptSecret(encrypted, { secrets: ["completely-different"] }),
      null,
    );
    const tampered = `${encrypted.slice(0, -2)}AA`;
    assert.equal(decryptSecret(tampered, { secrets: ["only-secret"] }), null);
  });
});

describe("mergePlatformAiConfig precedence", () => {
  const secrets = ["test-master-secret"];

  it("prefers DB-saved encrypted keys over env vars and falls back when cleared", () => {
    const merged = mergePlatformAiConfig(
      {
        defaultProvider: "anthropic",
        defaultModel: "claude-sonnet-4-20250514",
        openaiApiKey: encryptSecret("sk-db-openai", { secrets }),
        openrouterApiKey: null,
        anthropicApiKey: encryptSecret("sk-ant-db", { secrets }),
        awsAccessKeyId: null,
        awsSecretAccessKey: null,
        awsRegion: null,
        granolaApiKey: null,
      },
      {
        AI_PROVIDER: "openai",
        OPENAI_API_KEY: "sk-env-openai",
        OPENROUTER_API_KEY: "sk-or-env",
      },
      { secrets },
    );

    assert.equal(merged.defaultProvider, "anthropic");
    assert.equal(merged.defaultProviderSource, "database");
    assert.equal(merged.defaultModel, "claude-sonnet-4-20250514");

    assert.equal(merged.openaiApiKey, "sk-db-openai");
    assert.equal(merged.sources.openai, "database");
    assert.equal(merged.hasDbKeys.openai, true);
    assert.equal(merged.hasEnvKeys.openai, true);

    assert.equal(merged.openrouterApiKey, "sk-or-env");
    assert.equal(merged.sources.openrouter, "env");
    assert.equal(merged.hasDbKeys.openrouter, false);
    assert.equal(merged.hasEnvKeys.openrouter, true);

    assert.equal(merged.anthropicApiKey, "sk-ant-db");
    assert.equal(merged.sources.anthropic, "database");

    assert.equal(merged.sources.bedrock, "none");
    assert.equal(merged.sources.granola, "none");
  });

  it("handles Bedrock credentials requiring both access key and secret key", () => {
    const partial = mergePlatformAiConfig(
      {
        defaultProvider: "bedrock",
        defaultModel: null,
        openaiApiKey: null,
        openrouterApiKey: null,
        anthropicApiKey: null,
        awsAccessKeyId: encryptSecret("AKIA123", { secrets }),
        awsSecretAccessKey: null,
        awsRegion: "us-west-2",
        granolaApiKey: null,
      },
      {},
      { secrets },
    );
    assert.equal(partial.sources.bedrock, "none");
    assert.equal(partial.awsRegion, "us-west-2");

    const full = mergePlatformAiConfig(
      {
        defaultProvider: "bedrock",
        defaultModel: null,
        openaiApiKey: null,
        openrouterApiKey: null,
        anthropicApiKey: null,
        awsAccessKeyId: encryptSecret("AKIA123", { secrets }),
        awsSecretAccessKey: encryptSecret("SECRET456", { secrets }),
        awsRegion: "us-west-2",
        granolaApiKey: null,
      },
      {},
      { secrets },
    );
    assert.equal(full.sources.bedrock, "database");
    assert.equal(full.awsAccessKeyId, "AKIA123");
    assert.equal(full.awsSecretAccessKey, "SECRET456");
  });
});

describe("resolveEffectiveAiSelection", () => {
  const secrets = ["test-master-secret"];
  const platformConfig = mergePlatformAiConfig(
    {
      defaultProvider: "openai",
      defaultModel: "gpt-4o",
      openaiApiKey: encryptSecret("sk-platform-openai", { secrets }),
      openrouterApiKey: null,
      anthropicApiKey: encryptSecret("sk-platform-anthropic", { secrets }),
      awsAccessKeyId: null,
      awsSecretAccessKey: null,
      awsRegion: null,
      granolaApiKey: null,
    },
    {},
    { secrets },
  );

  it("uses org custom encrypted API key when present", () => {
    const resolved = resolveEffectiveAiSelection({
      orgSetting: {
        provider: "anthropic",
        apiKey: encryptSecret("sk-org-anthropic", { secrets }),
        granolaApiKey: null,
        model: "claude-3-5-sonnet-20241022",
        analysisModel: "claude-3-opus-20240229",
        draftingModel: "claude-sonnet-4-20250514",
        temperature: 0.4,
      },
      platformConfig,
      task: "analysis",
      cryptoOptions: { secrets },
    });

    assert.deepEqual(resolved, {
      provider: "anthropic",
      apiKey: "sk-org-anthropic",
      model: "claude-3-opus-20240229",
      awsSecretAccessKey: undefined,
      awsRegion: undefined,
      source: "org_key",
    });
  });

  it("honors org provider/model routing using matching platform key when org has no custom key", () => {
    const resolved = resolveEffectiveAiSelection({
      orgSetting: {
        provider: "anthropic",
        apiKey: null,
        granolaApiKey: null,
        model: "claude-sonnet-4-20250514",
        analysisModel: null,
        draftingModel: "claude-3-5-sonnet-20241022",
        temperature: 0.5,
      },
      platformConfig,
      task: "drafting",
      cryptoOptions: { secrets },
    });

    assert.deepEqual(resolved, {
      provider: "anthropic",
      apiKey: "sk-platform-anthropic",
      model: "claude-3-5-sonnet-20241022",
      awsSecretAccessKey: undefined,
      awsRegion: undefined,
      source: "org_routing_platform_key",
    });
  });

  it("falls back to platform default when org has no override or requested provider has no platform key", () => {
    const noOrg = resolveEffectiveAiSelection({
      orgSetting: null,
      platformConfig,
      cryptoOptions: { secrets },
    });
    assert.equal(noOrg?.source, "platform");
    assert.equal(noOrg?.provider, "openai");
    assert.equal(noOrg?.apiKey, "sk-platform-openai");
    assert.equal(noOrg?.model, "gpt-4o");

    const unconfiguredOrgProvider = resolveEffectiveAiSelection({
      orgSetting: {
        provider: "openrouter",
        apiKey: null,
        granolaApiKey: null,
        model: "anthropic/claude-opus-5.5",
        analysisModel: null,
        draftingModel: null,
        temperature: 0.7,
      },
      platformConfig,
      cryptoOptions: { secrets },
    });
    assert.equal(unconfiguredOrgProvider?.source, "platform");
    assert.equal(unconfiguredOrgProvider?.provider, "openai");
    assert.equal(unconfiguredOrgProvider?.apiKey, "sk-platform-openai");
  });
});
