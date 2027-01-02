import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  isAbortLikeError,
  withAiCompletionRetry,
} from "../src/lib/ai/completion-retry.ts";
import {
  generateAdaptiveCompletion,
  parseOrRetryAdaptiveTurn,
} from "../src/lib/adaptive-intake/stream-adaptive-completion.ts";
import { resolveAdaptiveTurnState } from "../src/lib/adaptive-intake/resolve-turn-state.ts";
import { buildAdaptiveIntakeSystemPrompt } from "../src/lib/ai/adaptive-intake-prompts.ts";
import { getIntakeQuestionsForClaims } from "../src/lib/legal/intake-requirements.ts";

const root = process.cwd();
const read = (rel) => readFileSync(path.join(root, rel), "utf8");
const baseCatalog = getIntakeQuestionsForClaims([]);

describe("Server-side AbortSignal cancellation for interrupted turns", () => {
  it("withAiCompletionRetry aborts immediately on pre-aborted signal and never retries AbortError", async () => {
    const ac = new AbortController();
    ac.abort();
    let calls = 0;

    await assert.rejects(
      () =>
        withAiCompletionRetry(
          async () => {
            calls += 1;
            return "ok";
          },
          { signal: ac.signal },
        ),
      (err) => isAbortLikeError(err),
    );
    assert.equal(calls, 0);

    // Abort thrown by operation must not trigger retries
    let abortCalls = 0;
    await assert.rejects(
      () =>
        withAiCompletionRetry(async () => {
          abortCalls += 1;
          const err = new Error("Aborted");
          err.name = "AbortError";
          throw err;
        }),
      (err) => isAbortLikeError(err),
    );
    assert.equal(abortCalls, 1);
  });

  it("withAiCompletionRetry cancels retry backoff sleep immediately when signal aborts", async () => {
    const ac = new AbortController();
    let attempts = 0;
    const started = Date.now();

    setTimeout(() => ac.abort(), 25);

    await assert.rejects(
      () =>
        withAiCompletionRetry(
          async () => {
            attempts += 1;
            const err = Object.assign(new Error("rate limited"), { status: 429 });
            throw err;
          },
          { signal: ac.signal, baseDelayMs: 5000, maxAttempts: 4 },
        ),
      (err) => isAbortLikeError(err),
    );

    assert.equal(attempts, 1);
    assert.ok(Date.now() - started < 1000, "backoff sleep should abort immediately");
  });

  it("generateAdaptiveCompletion stops mid-stream on AbortSignal without emitting post-abort deltas", async () => {
    const ac = new AbortController();
    const deltas = [];
    let completed = false;

    const provider = {
      name: "openrouter",
      async generateCompletion() {
        throw new Error("should not call generateCompletion");
      },
      async *streamCompletion() {
        yield '{"assistantMessage": "Hello ';
        ac.abort();
        yield 'should not appear", "complete": false}';
      },
    };

    await assert.rejects(
      () =>
        generateAdaptiveCompletion(
          provider,
          [{ role: "user", content: "hi" }],
          { temperature: 0.25, maxTokens: 4096, signal: ac.signal },
          {
            onAssistantDelta: (d) => deltas.push(d),
            onAssistantComplete: () => {
              completed = true;
            },
          },
        ),
      (err) => isAbortLikeError(err),
    );

    assert.equal(deltas.join(""), "Hello ");
    assert.equal(completed, false);
  });

  it("parseOrRetryAdaptiveTurn refuses to run retry completion when signal is already aborted", async () => {
    const ac = new AbortController();
    ac.abort();
    let retryCalls = 0;
    const provider = {
      name: "openrouter",
      async generateCompletion() {
        retryCalls += 1;
        return { content: '{"assistantMessage":"ok","complete":true}' };
      },
      async *streamCompletion() {
        yield "";
      },
    };

    await assert.rejects(
      () =>
        parseOrRetryAdaptiveTurn({
          provider,
          messages: [{ role: "user", content: "hi" }],
          options: { signal: ac.signal },
          rawContent: "unreadable",
        }),
      (err) => isAbortLikeError(err),
    );
    assert.equal(retryCalls, 0);
  });
});

describe("Interview prompt & state safeguards", () => {
  it("prevents premature completion when pending question is kept open and assistant asks a question", () => {
    const resolved = resolveAdaptiveTurnState({
      parsed: {
        complete: true,
        assistantMessage:
          "Got it — updated to San Jose, California. Do you have any emails or receipts that back this up?",
        nextQuestions: [
          { id: "key_documents", prompt: "What documents support your claim?" },
        ],
        coverage: {
          answeredQuestionIds: [
            "incident_date",
            "venue_facts",
            "opposing_identity",
            "damages_amount",
          ],
          missingCategories: ["evidence"],
        },
      },
      catalog: baseCatalog,
      answeredIds: ["incident_date", "venue_facts", "opposing_identity", "damages_amount"],
      pendingQuestionId: "key_documents",
    });

    assert.equal(resolved.complete, false);
    assert.equal(resolved.nextQuestions.length, 1);
    assert.equal(resolved.nextQuestions[0].id, "key_documents");
    assert.equal(resolved.nextCoverage.answeredQuestionIds.includes("key_documents"), false);
  });

  it("instructs the assistant on side questions, topic jumps, and unknown/skipped answers", () => {
    const sys = buildAdaptiveIntakeSystemPrompt("PLAINTIFF");
    assert.match(sys, /side or process question/i);
    assert.match(sys, /don't know|skip a question/i);
  });
});

describe("Interview routes, Twilio barge-in, and UI interrupt wiring", () => {
  it("propagates req.signal on public and case intake API routes and returns transcript on case GET", () => {
    const publicRoute = read("src/app/api/public/intake/[token]/route.ts");
    assert.match(publicRoute, /signal:\s*req\.signal/);

    const caseRoute = read("src/app/api/cases/[id]/intake/route.ts");
    assert.match(caseRoute, /signal:\s*req\.signal/);
    assert.match(caseRoute, /coverage:\s*true/);
    assert.match(caseRoute, /progress:\s*computeAdaptiveProgress/);

    const clientService = read("src/lib/client-intake/service.ts");
    assert.match(clientService, /throwIfTurnAborted/);
    assert.match(clientService, /uploadedDocuments/);

    const adaptiveService = read("src/lib/adaptive-intake/service.ts");
    assert.match(adaptiveService, /signal\?:\s*AbortSignal/);
    assert.match(adaptiveService, /if \(signal\?\.aborted\)/);
  });

  it("wires Twilio phone barge-in inside Gather, prevents silence redirect loops, and sets fromVoice: true", () => {
    const twilio = read("src/lib/client-intake/twilio-intake.ts");
    assert.match(twilio, /bargeIn:\s*true/);
    assert.match(twilio, /fromVoice:\s*true/);
    assert.match(twilio, /addSpeechGather\(response, speechUrl, intakeNoSpeechHeard\(\)/);
    assert.match(twilio, /const questionId = state\.currentQuestionId \?\? pending\[0\]\?\.id \?\? null/);
    assert.doesNotMatch(twilio, /Please speak after the tone/);
  });

  it("supports Type-mode live typing, Escape-to-stop, interrupt-and-send, and safe background refresh", () => {
    const flow = read("src/components/client-intake/public-intake-flow.tsx");
    assert.match(flow, /e\.key === "Escape" && submitting/);
    assert.match(flow, /transcript=\{transcript\}/);
    assert.match(flow, /loadMeta\(\{ background: true \}\)/);
    assert.match(flow, /sendSeqRef/);
    assert.match(flow, /Interrupt and send/);

    const hook = read("src/components/client-intake/use-public-intake.ts");
    assert.match(hook, /stateVersionRef/);
    assert.match(hook, /loadOptions\?:\s*\{\s*background\?:\s*boolean\s*\}/);
  });

  it("hardens VoicePanel with Cancel button, Escape stop, STT 503 fallback, live track check, and speech watchdog", () => {
    const panel = read("src/components/client-intake/public-intake-voice-panel.tsx");
    assert.match(panel, /stopAllAndIdle/);
    assert.match(panel, /event\.key === "Escape"/);
    assert.match(panel, /onCancelListen/);
    assert.match(panel, /Cancel recording/);
    assert.match(panel, /serverSttFallback/);
    assert.match(panel, /status === "no_speech"/);
    assert.match(panel, /status === "unavailable"/);
    assert.match(panel, /streamAlive/);
    assert.match(panel, /watchdogTimer/);
  });

  it("equips AdaptiveIntakePanel with AbortController interrupts, Stop/Escape, progress bar, and router.refresh()", () => {
    const panel = read("src/components/cases/adaptive-intake-panel.tsx");
    assert.match(panel, /activeTurnAbortRef/);
    assert.match(panel, /cancelTurn/);
    assert.match(panel, /e\.key === "Escape"/);
    assert.match(panel, /visibleTranscriptEntries/);
    assert.match(panel, /router\.refresh\(\)/);
    assert.match(panel, /Add follow-up or correction/);
    assert.match(panel, /Interrupt and send/);
  });

  it("falls back to buffered TTS when streaming MediaSource response body is empty instead of hanging", async () => {
    const { registerHooks } = await import("node:module");
    const { pathToFileURL } = await import("node:url");
    const hook = registerHooks({
      resolve(specifier, context, nextResolve) {
        if (specifier.startsWith("@/")) {
          const target = path.join(root, "src", `${specifier.slice(2)}.ts`);
          return nextResolve(pathToFileURL(target).href, context);
        }
        return nextResolve(specifier, context);
      },
    });

    const { playIntakeTts } = await import(
      "../src/lib/client-intake/intake-tts-playback.ts"
    );

    class FakeEventTarget {
      #listeners = new Map();
      addEventListener(type, fn, opts) {
        const list = this.#listeners.get(type) ?? [];
        list.push({ fn, once: Boolean(opts?.once) });
        this.#listeners.set(type, list);
      }
      removeEventListener(type, fn) {
        const list = this.#listeners.get(type);
        if (!list) return;
        this.#listeners.set(
          type,
          list.filter((item) => item.fn !== fn),
        );
      }
      dispatch(type, event = {}) {
        const list = [...(this.#listeners.get(type) ?? [])];
        for (const item of list) {
          if (item.once) this.removeEventListener(type, item.fn);
          item.fn(event);
        }
      }
    }

    class FakeAudioElement extends FakeEventTarget {
      src = "";
      srcObject = null;
      muted = false;
      volume = 1;
      paused = true;
      currentTime = 0;
      isConnected = true;
      preload = "auto";
      style = {};
      onended = null;
      onerror = null;
      setAttribute() {}
      removeAttribute(name) {
        if (name === "src") this.src = "";
      }
      pause() {
        this.paused = true;
      }
      load() {}
      play() {
        this.paused = false;
        setTimeout(() => this.dispatch("ended"), 5);
        return Promise.resolve();
      }
    }

    class FakeSourceBuffer extends FakeEventTarget {
      updating = false;
      appendBuffer() {}
      abort() {}
    }

    class FakeMediaSource extends FakeEventTarget {
      static isTypeSupported(mime) {
        return mime === "audio/mpeg";
      }
      readyState = "open";
      constructor() {
        super();
        setTimeout(() => this.dispatch("sourceopen"), 5);
      }
      addSourceBuffer() {
        return new FakeSourceBuffer();
      }
      endOfStream() {
        this.readyState = "ended";
      }
    }

    const fakeAudio = new FakeAudioElement();
    const prevWindow = globalThis.window;
    const prevDocument = globalThis.document;
    const prevFetch = globalThis.fetch;
    const prevMediaSource = globalThis.MediaSource;
    const prevCreateObjectURL = URL.createObjectURL;
    const prevRevokeObjectURL = URL.revokeObjectURL;

    let bufferedCalls = 0;
    try {
      globalThis.window = {
        __lawstackIntakeAudioElement: fakeAudio,
        __lawstackIntakeAudioUnlocked: true,
      };
      globalThis.document = {
        createElement: () => fakeAudio,
        body: { appendChild: () => {} },
      };
      globalThis.MediaSource = FakeMediaSource;
      URL.createObjectURL = () => "blob:empty-fallback-test";
      URL.revokeObjectURL = () => {};
      globalThis.fetch = async (url) => {
        const href = String(url);
        if (href.endsWith("/voice/tts/stream")) {
          // Empty 0-byte streaming response
          return new Response(new Uint8Array(0), {
            status: 200,
            headers: { "Content-Type": "audio/mpeg" },
          });
        }
        bufferedCalls += 1;
        return new Response(new Uint8Array([1, 2, 3, 4]), {
          status: 200,
          headers: { "Content-Type": "audio/mpeg" },
        });
      };

      const played = await playIntakeTts("tok", "Fallback check");
      assert.equal(played, true);
      assert.equal(bufferedCalls, 1);
    } finally {
      hook.deregister();
      globalThis.window = prevWindow;
      globalThis.document = prevDocument;
      globalThis.fetch = prevFetch;
      globalThis.MediaSource = prevMediaSource;
      URL.createObjectURL = prevCreateObjectURL;
      URL.revokeObjectURL = prevRevokeObjectURL;
    }
  });
});
