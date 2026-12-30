import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveAdaptiveTurnState } from "../src/lib/adaptive-intake/resolve-turn-state.ts";
import {
  generateAdaptiveCompletion,
  parseOrRetryAdaptiveTurn,
} from "../src/lib/adaptive-intake/stream-adaptive-completion.ts";
import { getIntakeQuestionsForClaims } from "../src/lib/legal/intake-requirements.ts";
import { publicIntakeTurnValidationError } from "../src/lib/client-intake/public-turn-validation.ts";
import { classifyPublicIntakeTurnError } from "../src/lib/client-intake/public-turn-errors.ts";
import { buildOpenAIChatParams } from "../src/lib/ai/provider-config.ts";

const baseCatalog = getIntakeQuestionsForClaims([]);
const allBaseIds = baseCatalog.map((q) => q.id);

describe("resolveAdaptiveTurnState — no-dead-end invariant", () => {
  it("auto-completes instead of stalling on 'share a bit more detail' when all catalog questions are covered and model omits complete", () => {
    const resolved = resolveAdaptiveTurnState({
      parsed: {
        complete: false,
        assistantMessage: "",
        nextQuestions: [],
        coverage: { answeredQuestionIds: allBaseIds, missingCategories: [] },
      },
      catalog: baseCatalog,
      answeredIds: allBaseIds,
    });

    assert.equal(resolved.complete, true);
    assert.deepEqual(resolved.nextQuestions, []);
    assert.doesNotMatch(resolved.assistantMessage, /share a bit more detail/i);
    assert.match(resolved.assistantMessage, /legal team will review/i);
  });

  it("auto-completes when all catalog questions are answered in the current turn and model gives a closing line with complete: false", () => {
    const resolved = resolveAdaptiveTurnState({
      parsed: {
        complete: false,
        assistantMessage: "Thank you for sharing all four PDFs and the full timeline.",
        nextQuestions: [],
        coverage: { answeredQuestionIds: allBaseIds, missingCategories: [] },
      },
      catalog: baseCatalog,
      answeredIds: [],
    });

    assert.equal(resolved.complete, true);
    assert.deepEqual(resolved.nextQuestions, []);
    assert.equal(
      resolved.assistantMessage,
      "Thank you for sharing all four PDFs and the full timeline.",
    );
  });

  it("synthesizes a follow-up question when all catalog questions are covered but the assistant asks a clarifying question", () => {
    const resolved = resolveAdaptiveTurnState({
      parsed: {
        complete: false,
        assistantMessage: "Has she signed the December 15th severance draft yet?",
        nextQuestions: [],
        coverage: { answeredQuestionIds: allBaseIds, missingCategories: [] },
      },
      catalog: baseCatalog,
      answeredIds: allBaseIds,
    });

    assert.equal(resolved.complete, false);
    assert.equal(resolved.nextQuestions.length, 1);
    assert.match(resolved.nextQuestions[0].id, /^followup_/);
    assert.equal(
      resolved.nextQuestions[0].prompt,
      "Has she signed the December 15th severance draft yet?",
    );
  });

  it("uses merged coverage for fallback questions so already-answered items from this turn are not re-asked", () => {
    const resolved = resolveAdaptiveTurnState({
      parsed: {
        complete: false,
        assistantMessage: "Thanks — what damages are you seeking?",
        nextQuestions: [],
        coverage: {
          answeredQuestionIds: ["incident_date", "venue_facts", "opposing_identity"],
          missingCategories: ["damages", "evidence"],
        },
      },
      catalog: baseCatalog,
      answeredIds: [],
    });

    assert.equal(resolved.complete, false);
    assert.deepEqual(
      resolved.nextQuestions.map((q) => q.id),
      ["damages_amount", "key_documents"],
    );
  });
});

describe("generateAdaptiveCompletion & parseOrRetryAdaptiveTurn resilience", () => {
  it("falls back to generateCompletion when streamCompletion yields empty content", async () => {
    let nonStreamCalls = 0;
    const provider = {
      name: "openrouter",
      async generateCompletion() {
        nonStreamCalls += 1;
        return {
          content: JSON.stringify({
            assistantMessage: "Got it — thank you.",
            complete: true,
            nextQuestions: [],
          }),
        };
      },
      async *streamCompletion() {
        // Yields nothing (e.g. upstream reasoning exhausted budget or blank stream)
      },
    };

    const res = await generateAdaptiveCompletion(
      provider,
      [{ role: "user", content: "story" }],
      { temperature: 0.25, maxTokens: 4096 },
      { onAssistantDelta: () => {} },
    );

    assert.equal(nonStreamCalls, 1);
    assert.match(res.content, /Got it — thank you/);
  });

  it("throws an empty-response error (mapped to 502) when both stream and fallback return blank", async () => {
    const provider = {
      name: "openrouter",
      async generateCompletion() {
        return { content: "   " };
      },
      async *streamCompletion() {
        // empty
      },
    };

    await assert.rejects(
      () =>
        generateAdaptiveCompletion(
          provider,
          [{ role: "user", content: "story" }],
          { temperature: 0.25, maxTokens: 4096 },
          { onAssistantDelta: () => {} },
        ),
      (err) => {
        const classified = classifyPublicIntakeTurnError(err);
        return classified?.status === 502;
      },
    );
  });

  it("retries once on unreadable JSON and succeeds when retry returns valid JSON", async () => {
    let retryCalls = 0;
    const provider = {
      name: "openrouter",
      async generateCompletion() {
        retryCalls += 1;
        return {
          content: JSON.stringify({
            assistantMessage: "Thanks — what happened next?",
            complete: false,
            nextQuestions: [{ id: "incident_date", prompt: "When did it happen?" }],
          }),
        };
      },
      async *streamCompletion() {
        yield "";
      },
    };

    const parsed = await parseOrRetryAdaptiveTurn({
      provider,
      messages: [{ role: "user", content: "story" }],
      options: { temperature: 0.25, maxTokens: 4096 },
      rawContent: "not valid json at all",
    });

    assert.equal(retryCalls, 1);
    assert.equal(parsed.assistantMessage, "Thanks — what happened next?");
  });

  it("throws SyntaxError (mapped to 502) when both initial and retry outputs are unreadable", async () => {
    const provider = {
      name: "openrouter",
      async generateCompletion() {
        return { content: "still not json" };
      },
      async *streamCompletion() {
        yield "";
      },
    };

    await assert.rejects(
      () =>
        parseOrRetryAdaptiveTurn({
          provider,
          messages: [{ role: "user", content: "story" }],
          options: { temperature: 0.25, maxTokens: 4096 },
          rawContent: "not json",
        }),
      (err) => {
        const classified = classifyPublicIntakeTurnError(err);
        return err instanceof SyntaxError && classified?.status === 502;
      },
    );
  });
});

describe("publicIntakeTurnValidationError follow-up turns", () => {
  it("allows short follow-up replies when a prior narrative already exists", () => {
    assert.equal(
      publicIntakeTurnValidationError(
        { narrative: "No, not yet." },
        { hasPriorNarrative: true },
      ),
      null,
    );
  });

  it("still enforces 20 characters on the initial typed narrative", () => {
    assert.match(
      publicIntakeTurnValidationError(
        { narrative: "No, not yet." },
        { hasPriorNarrative: false },
      ) ?? "",
      /20 characters/,
    );
  });
});

describe("buildOpenAIChatParams OpenRouter reasoning models", () => {
  it("expands max_tokens and sets low reasoning effort for OpenRouter GLM-5 and GPT-6 models", () => {
    for (const model of ["z-ai/glm-5.3-flash", "openai/gpt-6-astra"]) {
      const params = buildOpenAIChatParams(
        "openrouter",
        model,
        [{ role: "user", content: "intake" }],
        { temperature: 0.25, maxTokens: 4096 },
      );
      assert.equal(params.max_tokens, 8192, `expected 8192 max_tokens for ${model}`);
      assert.deepEqual(params.reasoning, { effort: "low" }, `expected low reasoning for ${model}`);
    }
  });
});
