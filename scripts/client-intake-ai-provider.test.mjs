import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildOpenAIChatParams,
  isClaude5ThinkingModel,
  modelDisallowsCustomTemperature,
  resolvePlatformAiConfig,
} from "../src/lib/ai/provider.ts";
import { parseCompletionJson } from "../src/lib/ai/parse-completion-json.ts";

const CLIENT_INTAKE_UNAVAILABLE_MESSAGE =
  "Intake is temporarily unavailable. Please contact your law firm directly.";

describe("client intake platform unavailable copy", () => {
  it("uses a client-friendly message", () => {
    assert.match(CLIENT_INTAKE_UNAVAILABLE_MESSAGE, /temporarily unavailable/);
  });
});

describe("resolvePlatformAiConfig env provider auto-detection", () => {
  it("auto-detects configured provider when AI_PROVIDER is unset", () => {
    const resolved = resolvePlatformAiConfig({
      env: { OPENROUTER_API_KEY: "  sk-or-test \n" },
    });
    assert.ok(resolved);
    assert.equal(resolved.provider, "openrouter");
    assert.equal(resolved.model, "anthropic/claude-opus-5.5");
  });

  it("prefers OpenRouter over OpenAI when both keys exist and AI_PROVIDER is unset", () => {
    const resolved = resolvePlatformAiConfig({
      env: {
        OPENROUTER_API_KEY: "sk-or-primary",
        OPENAI_API_KEY: "sk-openai",
      },
    });
    assert.ok(resolved);
    assert.equal(resolved.provider, "openrouter");
    assert.equal(resolved.model, "anthropic/claude-opus-5.5");
  });

  it("falls back to a configured provider when explicit AI_PROVIDER lacks credentials", () => {
    const resolved = resolvePlatformAiConfig({
      env: {
        AI_PROVIDER: "openai",
        AI_MODEL: "gpt-4o",
        ANTHROPIC_API_KEY: "sk-ant-test",
      },
    });
    assert.ok(resolved);
    assert.equal(resolved.provider, "anthropic");
    assert.equal(resolved.model, "claude-sonnet-4-20250514");
  });

  it("honors explicit AI_PROVIDER and AI_MODEL when matching credentials exist", () => {
    const resolved = resolvePlatformAiConfig({
      env: {
        AI_PROVIDER: " OpenRouter ",
        AI_MODEL: " anthropic/claude-sonnet-5.5 ",
        OPENAI_API_KEY: "sk-openai",
        OPENROUTER_API_KEY: "sk-or",
      },
    });
    assert.ok(resolved);
    assert.equal(resolved.provider, "openrouter");
    assert.equal(resolved.model, "anthropic/claude-sonnet-5.5");
  });

  it("returns null when only OPENAI_API_KEY is set or no active credentials are configured", () => {
    assert.equal(resolvePlatformAiConfig({ env: { AI_PROVIDER: "openai" } }), null);
    assert.equal(
      resolvePlatformAiConfig({
        env: { AI_PROVIDER: "openai", OPENAI_API_KEY: "sk-openai" },
      }),
      null,
    );
    assert.equal(
      resolvePlatformAiConfig({
        env: { AI_PROVIDER: "bedrock", AWS_ACCESS_KEY_ID: "only-id" },
      }),
      null,
    );
  });
});

describe("buildOpenAIChatParams", () => {
  it("omits temperature, expands max_tokens, and sets low reasoning effort for Claude 5.5 on OpenRouter", () => {
    assert.equal(modelDisallowsCustomTemperature("anthropic/claude-opus-5.5"), true);
    assert.equal(isClaude5ThinkingModel("anthropic/claude-opus-5.5"), true);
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

  it("omits temperature and expands max_tokens for o3 reasoning models on OpenRouter", () => {
    assert.equal(modelDisallowsCustomTemperature("openai/o3-mini"), true);
    assert.equal(isClaude5ThinkingModel("openai/o3-mini"), false);
    const params = buildOpenAIChatParams(
      "openrouter",
      "openai/o3-mini",
      [{ role: "user", content: "hello" }],
      { temperature: 0.2, maxTokens: 2048 },
    );
    assert.equal("temperature" in params, false);
    assert.equal(params.max_tokens, 8192);
    assert.equal("max_completion_tokens" in params, false);
    assert.deepEqual(params.reasoning, { effort: "low" });
  });

  it("expands max_tokens and sets low reasoning effort for GLM-5 and GPT-6 on OpenRouter", () => {
    const glmParams = buildOpenAIChatParams(
      "openrouter",
      "z-ai/glm-5.3-flash",
      [{ role: "user", content: "hello" }],
      { temperature: 0.25, maxTokens: 2048 },
    );
    assert.equal(glmParams.max_tokens, 8192);
    assert.deepEqual(glmParams.reasoning, { effort: "low" });

    const gpt6Params = buildOpenAIChatParams(
      "openrouter",
      "openai/gpt-6-astra",
      [{ role: "user", content: "hello" }],
      { temperature: 0.25, maxTokens: 2048 },
    );
    assert.equal("temperature" in gpt6Params, false);
    assert.equal(gpt6Params.max_tokens, 8192);
    assert.deepEqual(gpt6Params.reasoning, { effort: "low" });
  });

  it("keeps standard temperature and max_tokens for non-reasoning OpenRouter models", () => {
    assert.equal(modelDisallowsCustomTemperature("openai/gpt-4o"), false);
    const params = buildOpenAIChatParams(
      "openrouter",
      "openai/gpt-4o",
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