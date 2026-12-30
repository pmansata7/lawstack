import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  decryptSecret,
  encryptSecret,
  isEncryptedSecret,
} from "../src/lib/security/secret-crypto.ts";
import { mergePlatformEnvWithDb } from "../src/lib/ai/platform-config-core.ts";
import { resolvePlatformAiConfig } from "../src/lib/ai/provider.ts";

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
    const encrypted = encryptSecret("sk-ant-live", { secrets });
    assert.equal(encryptSecret(encrypted, { secrets }), encrypted);
    assert.equal(
      decryptSecret("sk-legacy-plaintext", { secrets }),
      "sk-legacy-plaintext",
    );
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

describe("mergePlatformEnvWithDb + resolvePlatformAiConfig integration", () => {
  const secrets = ["test-master-secret"];

  it("merges encrypted DB overrides over process.env and falls back when cleared", () => {
    const merged = mergePlatformEnvWithDb(
      {
        defaultProvider: "anthropic",
        defaultModel: "claude-sonnet-4-20250514",
        openaiApiKey: encryptSecret("sk-db-openai", { secrets }),
        openrouterApiKey: null,
        cartesiaApiKey: null,
        anthropicApiKey: encryptSecret("sk-ant-db", { secrets }),
        awsAccessKeyId: null,
        awsSecretAccessKey: null,
        awsRegion: null,
      },
      {
        AI_PROVIDER: "openai",
        OPENAI_API_KEY: "sk-env-openai",
        OPENROUTER_API_KEY: "sk-or-env",
      },
      { secrets },
    );

    assert.equal(merged.env.AI_PROVIDER, "anthropic");
    assert.equal(merged.env.AI_MODEL, "claude-sonnet-4-20250514");
    assert.equal(merged.env.OPENAI_API_KEY, "sk-db-openai");
    assert.equal(merged.env.OPENROUTER_API_KEY, "sk-or-env");
    assert.equal(merged.env.ANTHROPIC_API_KEY, "sk-ant-db");

    assert.equal(merged.sources.openai, "database");
    assert.equal(merged.hasDbKeys.openai, true);
    assert.equal(merged.hasEnvKeys.openai, true);
    assert.equal(merged.sources.openrouter, "env");
    assert.equal(merged.sources.anthropic, "database");
    assert.equal(merged.sources.bedrock, "none");

    const resolved = resolvePlatformAiConfig({ env: merged.env });
    assert.deepEqual(resolved, {
      provider: "anthropic",
      model: "claude-sonnet-4-20250514",
      temperature: 0.7,
      usedOrgRouting: false,
    });
  });

  it("handles Bedrock credentials requiring both access key and secret key", () => {
    const partial = mergePlatformEnvWithDb(
      {
        defaultProvider: "bedrock",
        defaultModel: null,
        openaiApiKey: null,
        openrouterApiKey: null,
        cartesiaApiKey: null,
        anthropicApiKey: null,
        awsAccessKeyId: encryptSecret("AKIA123", { secrets }),
        awsSecretAccessKey: null,
        awsRegion: "us-west-2",
      },
      {},
      { secrets },
    );
    assert.equal(partial.sources.bedrock, "none");
    assert.equal(partial.awsRegion, "us-west-2");

    const full = mergePlatformEnvWithDb(
      {
        defaultProvider: "bedrock",
        defaultModel: null,
        openaiApiKey: null,
        openrouterApiKey: null,
        anthropicApiKey: null,
        awsAccessKeyId: encryptSecret("AKIA123", { secrets }),
        awsSecretAccessKey: encryptSecret("SECRET456", { secrets }),
        awsRegion: "us-west-2",
      },
      {},
      { secrets },
    );
    assert.equal(full.sources.bedrock, "database");
    assert.equal(full.env.AWS_ACCESS_KEY_ID, "AKIA123");
    assert.equal(full.env.AWS_SECRET_ACCESS_KEY, "SECRET456");
    assert.equal(full.env.AWS_REGION, "us-west-2");
  });
});
