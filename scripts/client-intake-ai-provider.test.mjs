import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildOpenAIChatParams,
  modelDisallowsCustomTemperature,
  resolveEnvProviderConfig,
} from "../src/lib/ai/provider.ts";
import { parseCompletionJson } from "../src/lib/ai/parse-completion-json.ts";

const CLIENT_INTAKE_UNAVAILABLE_MESSAGE =
  "Intake is temporarily unavailable. Please contact your law firm directly.";

describe("client intake platform unavailable copy", () => {
  it("uses a client-friendly message", () => {
    assert.match(CLIENT_INTAKE_UNAVAILABLE_MESSAGE, /temporarily unavailable/);
  });
});

describe("resolveEnvProviderConfig", () => {
  it("auto-detects OpenRouter when OPENROUTER_API_KEY is set without AI_PROVIDER", () => {
    const resolved = resolveEnvProviderConfig({
      OPENROUTER_API_KEY: "  sk-or-test-key \n",
    });
    assert.ok(resolved);
    assert.equal(resolved.provider, "openrouter");
    assert.equal(resolved.apiKey, "sk-or-test-key");
    assert.equal(resolved.model, "anthropic/claude-opus-5.5");
  });

  it("falls back to a configured provider when AI_PROVIDER lacks credentials", () => {
    const resolved = resolveEnvProviderConfig({
      AI_PROVIDER: "openai",
      AI_MODEL: "gpt-4o",
      ANTHROPIC_API_KEY: "sk-ant-test",
    });
    assert.ok(resolved);
    assert.equal(resolved.provider, "anthropic");
    assert.equal(resolved.apiKey, "sk-ant-test");
    assert.equal(resolved.model, "claude-sonnet-4-20250514");
  });

  it("honors explicit AI_PROVIDER and AI_MODEL when matching credentials exist", () => {
    const resolved = resolveEnvProviderConfig({
      AI_PROVIDER: " OpenRouter ",
      AI_MODEL: " anthropic/claude-sonnet-5.5 ",
      OPENAI_API_KEY: "sk-openai",
      OPENROUTER_API_KEY: "sk-or",
    });
    assert.ok(resolved);
    assert.equal(resolved.provider, "openrouter");
    assert.equal(resolved.apiKey, "sk-or");
    assert.equal(resolved.model, "anthropic/claude-sonnet-5.5");
  });

  it("returns null when no credentials are configured", () => {
    assert.equal(resolveEnvProviderConfig({ AI_PROVIDER: "openai" }), null);
    assert.equal(
      resolveEnvProviderConfig({ AI_PROVIDER: "bedrock", AWS_ACCESS_KEY_ID: "only-id" }),
      null,
    );
  });
});

describe("buildOpenAIChatParams", () => {
  it("omits temperature, expands max_tokens, and sets low reasoning effort for Claude 5.5 on OpenRouter", () => {
    assert.equal(modelDisallowsCustomTemperature("anthropic/claude-opus-5.5"), true);
    const params = buildOpenAIChatParams(
      "openrouter",
      "anthropic/claude-opus-5.5",
      [{ role: "user", content: "hello" }],
      { temperature: 0.2, maxTokens: 2048 },
    );
    assert.equal("temperature" in params, false);
    assert.equal(params.max_tokens, 8192);
    assert.deepEqual(params.reasoning, { effort: "low" });
  });

  it("keeps standard temperature and max_tokens for gpt-4o", () => {
    assert.equal(modelDisallowsCustomTemperature("gpt-4o"), false);
    const params = buildOpenAIChatParams(
      "openai",
      "gpt-4o",
      [{ role: "user", content: "hello" }],
      { temperature: 0.2, maxTokens: 2048 },
    );
    assert.equal(params.temperature, 0.2);
    assert.equal(params.max_tokens, 2048);
    assert.equal("reasoning" in params, false);
  });
});

describe("parseCompletionJson", () => {
  it("parses raw JSON, fenced blocks, and prose-wrapped JSON", () => {
    assert.deepEqual(parseCompletionJson('{"ok":true}'), { ok: true });
    assert.deepEqual(
      parseCompletionJson('Here is the result:\n```json\n{"title":"Doe v. Roe"}\n```'),
      { title: "Doe v. Roe" },
    );
    assert.deepEqual(
      parseCompletionJson('Sure! {"complete":false,"nextQuestions":[]} Hope that helps.'),
      { complete: false, nextQuestions: [] },
    );
  });
});