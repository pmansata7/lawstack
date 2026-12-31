import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { StreamingJsonStringFieldExtractor } from "../src/lib/ai/stream-json-field.ts";
import { generateAdaptiveCompletion } from "../src/lib/adaptive-intake/stream-adaptive-completion.ts";
import {
  consumeIntakeSseStream,
  formatIntakeSseEvent,
} from "../src/lib/client-intake/intake-sse.ts";
import { parseAdaptiveTurnJson } from "../src/lib/adaptive-intake/parse-adaptive-turn.ts";
import {
  buildAdaptiveIntakeSystemPrompt,
  buildAdaptiveIntakeUserPrompt,
} from "../src/lib/ai/adaptive-intake-prompts.ts";

const root = process.cwd();
const read = (rel) => readFileSync(path.join(root, rel), "utf8");

describe("StreamingJsonStringFieldExtractor", () => {
  it("streams assistantMessage deltas across 1-character chunks and completes before trailing JSON", () => {
    const payload =
      '```json\n{\n  "assistantMessage": "Got it \\u2014 March 1st helps.\\nDid they send a \\"breakdown\\"?",\n  "complete": false,\n  "nextQuestions": [{"id": "q1", "prompt": "Test?"}]\n}\n```';

    const deltas = [];
    let completedAtIndex = -1;
    let completedValue = "";

    const extractor = new StreamingJsonStringFieldExtractor("assistantMessage", {
      onDelta: (delta) => deltas.push(delta),
      onComplete: (val) => {
        completedValue = val;
      },
    });

    for (let i = 0; i < payload.length; i += 1) {
      extractor.push(payload[i]);
      if (completedAtIndex === -1 && extractor.isComplete) {
        completedAtIndex = i;
      }
    }

    assert.equal(
      deltas.join(""),
      'Got it — March 1st helps.\nDid they send a "breakdown"?',
    );
    assert.equal(completedValue, deltas.join(""));
    assert.ok(
      completedAtIndex > 0 && completedAtIndex < payload.indexOf('"nextQuestions"'),
      "should complete assistantMessage before trailing JSON finishes",
    );
  });

  it("extracts assistantMessage even when preceded by nested objects, arrays, and strings", () => {
    const payload = JSON.stringify({
      complete: false,
      coverage: { answeredQuestionIds: ["a", "b"], nested: { brace: "}" } },
      nextQuestions: [{ id: "q1", prompt: 'Has "quotes" and {braces}' }],
      assistantMessage: "Thanks — what happened next?",
    });

    let result = "";
    const extractor = new StreamingJsonStringFieldExtractor("assistantMessage", {
      onDelta: (d) => {
        result += d;
      },
    });
    extractor.push(payload.slice(0, 40));
    extractor.push(payload.slice(40));

    assert.equal(result, "Thanks — what happened next?");
    assert.equal(extractor.isComplete, true);
  });

  it("handles null target values gracefully", () => {
    const deltas = [];
    const extractor = new StreamingJsonStringFieldExtractor("assistantMessage", {
      onDelta: (d) => deltas.push(d),
    });
    extractor.push('{"assistantMessage": null, "complete": true}');
    assert.deepEqual(deltas, []);
    assert.equal(extractor.isComplete, false);
  });
});

describe("generateAdaptiveCompletion", () => {
  it("streams assistantMessage deltas via provider.streamCompletion and returns full JSON", async () => {
    const chunks = [
      '{"assistant',
      'Message": "Hello ',
      'there — when did it happen?", ',
      '"complete": false}',
    ];
    const provider = {
      name: "openrouter",
      async generateCompletion() {
        throw new Error("should not call generateCompletion when streaming");
      },
      async *streamCompletion() {
        for (const c of chunks) yield c;
      },
    };

    const seen = [];
    let finishedLine = "";
    const res = await generateAdaptiveCompletion(
      provider,
      [{ role: "user", content: "hi" }],
      { temperature: 0.2, maxTokens: 512 },
      {
        onAssistantDelta: (d) => seen.push(d),
        onAssistantComplete: (full) => {
          finishedLine = full;
        },
      },
    );

    assert.equal(seen.join(""), "Hello there — when did it happen?");
    assert.equal(finishedLine, "Hello there — when did it happen?");
    assert.equal(res.content, chunks.join(""));
  });

  it("fails fast on billing errors without retrying", async () => {
    let calls = 0;
    const provider = {
      name: "openrouter",
      async generateCompletion() {
        return { content: "{}" };
      },
      async *streamCompletion() {
        calls += 1;
        const err = Object.assign(new Error("credit_balance_exhausted"), {
          status: 429,
          code: "credit_balance_exhausted",
        });
        throw err;
        yield "";
      },
    };

    await assert.rejects(
      () =>
        generateAdaptiveCompletion(
          provider,
          [{ role: "user", content: "hi" }],
          {},
          { onAssistantDelta: () => {} },
        ),
      /credit_balance_exhausted/,
    );
    assert.equal(calls, 1);
  });

  it("falls back to generateCompletion when streamCompletion yields empty output", async () => {
    let generateCalled = 0;
    const provider = {
      name: "openrouter",
      async generateCompletion() {
        generateCalled += 1;
        return {
          content: '{"assistantMessage":"Thanks — roughly how much are you out?","complete":false}',
        };
      },
      async *streamCompletion() {
        // Yields nothing (e.g. reasoning exhaustion or empty stream).
      },
    };

    const deltas = [];
    let completed = "";
    const res = await generateAdaptiveCompletion(
      provider,
      [{ role: "user", content: "hi" }],
      { temperature: 0.25, maxTokens: 4096 },
      {
        onAssistantDelta: (d) => deltas.push(d),
        onAssistantComplete: (full) => {
          completed = full;
        },
      },
    );

    assert.equal(generateCalled, 1);
    assert.equal(deltas.join(""), "Thanks — roughly how much are you out?");
    assert.equal(completed, "Thanks — roughly how much are you out?");
    assert.match(res.content, /roughly how much/);
  });
});

describe("intake SSE encoding & consumption", () => {
  it("parses delta, assistant_done, and done events across split byte chunks", async () => {
    const raw =
      formatIntakeSseEvent("delta", { text: "Got it — " }) +
      formatIntakeSseEvent("delta", { text: "when did you move out?" }) +
      formatIntakeSseEvent("assistant_done", {
        assistantMessage: "Got it — when did you move out?",
      }) +
      formatIntakeSseEvent("done", {
        complete: false,
        progress: 35,
        nextQuestions: [{ id: "move_out_date", prompt: "Move-out date?" }],
      });

    const bytes = new TextEncoder().encode(raw);
    const stream = new ReadableStream({
      start(controller) {
        // Split into awkward 11-byte slices to test partial chunk buffering.
        for (let i = 0; i < bytes.length; i += 11) {
          controller.enqueue(bytes.slice(i, i + 11));
        }
        controller.close();
      },
    });

    const deltas = [];
    let assistantDone = "";
    const done = await consumeIntakeSseStream(stream, {
      onDelta: (t) => deltas.push(t),
      onAssistantDone: (m) => {
        assistantDone = m;
      },
    });

    assert.equal(deltas.join(""), "Got it — when did you move out?");
    assert.equal(assistantDone, "Got it — when did you move out?");
    assert.equal(done.progress, 35);
    assert.equal(done.nextQuestions[0].id, "move_out_date");
  });

  it("propagates SSE error events with HTTP status", async () => {
    const raw = formatIntakeSseEvent("error", {
      error: "Intake is busy right now.",
      status: 429,
    });
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(raw));
        controller.close();
      },
    });

    await assert.rejects(
      () => consumeIntakeSseStream(stream),
      (err) => err instanceof Error && err.message === "Intake is busy right now." && err.status === 429,
    );
  });
});

describe("single-call adaptive parsing & intake latency contracts", () => {
  it("parses suggestedTimeline alongside suggestedFacts in a single adaptive turn", () => {
    const parsed = parseAdaptiveTurnJson(
      JSON.stringify({
        assistantMessage: "Got it — March 1st helps. Did they send an itemized list?",
        complete: false,
        nextQuestions: [{ id: "itemized_statement", prompt: "Itemized list?" }],
        suggestedFacts: [{ statement: "Client moved out on 2025-03-01.", category: "INCIDENT" }],
        suggestedTimeline: [
          {
            date: "2025-03-01",
            title: "Moved out and returned keys",
            description: "Client vacated the unit.",
          },
        ],
      }),
    );

    assert.equal(parsed.suggestedFacts?.length, 1);
    assert.equal(parsed.suggestedTimeline?.length, 1);
    assert.equal(parsed.suggestedTimeline?.[0]?.date, "2025-03-01");
  });

  it("eliminates serial answer-merge LLM call in client-intake and adaptive-intake services", () => {
    const clientService = read("src/lib/client-intake/service.ts");
    const adaptiveService = read("src/lib/adaptive-intake/service.ts");
    assert.doesNotMatch(clientService, /buildAdaptiveAnswerMergePrompt/);
    assert.doesNotMatch(adaptiveService, /buildAdaptiveAnswerMergePrompt/);
    assert.match(clientService, /generateAdaptiveCompletion/);
    assert.match(adaptiveService, /generateAdaptiveCompletion/);
    assert.match(clientService, /scheduleAfter/);
  });

  it("hydrates initialMeta on the server and returns meta from firm-intake POST", () => {
    const intakePage = read("src/app/intake/[token]/page.tsx");
    const startPage = read("src/app/start/[slug]/page.tsx");
    const firmRoute = read("src/app/api/public/firm-intake/[slug]/route.ts");
    assert.match(intakePage, /getPublicIntakeMeta/);
    assert.match(intakePage, /initialMeta=/);
    assert.match(startPage, /getPublicIntakeMeta/);
    assert.match(startPage, /initialMeta=/);
    assert.match(firmRoute, /getPublicIntakeMeta/);
  });

  it("plays MediaSource TTS on first chunk arrival and supports AbortSignal cancellation", () => {
    const tts = read("src/lib/client-intake/intake-tts-playback.ts");
    assert.match(tts, /onFirstChunkAppended/);
    assert.match(tts, /startPlaybackOnce/);
    assert.match(tts, /signal\?: AbortSignal/);
  });

  it("renders a conversational intake composer with optimistic messages and streaming replies", () => {
    const flow = read("src/components/client-intake/public-intake-flow.tsx");
    const hook = read("src/components/client-intake/use-public-intake.ts");
    assert.match(hook, /optimisticUserMessage/);
    assert.match(hook, /streamingAssistantMessage/);
    assert.match(hook, /text\/event-stream/);
    assert.match(flow, /e\.key === "Enter" && !e\.shiftKey/);
    assert.match(flow, /optimisticUserMessage=/);
    assert.match(flow, /streamingAssistantMessage=/);
  });

  it("audits already-mentioned details, filters answered catalog items, and passes known context in prompts", () => {
    const sys = buildAdaptiveIntakeSystemPrompt("PLAINTIFF");
    assert.match(sys, /NEVER re-ask details the client already mentioned/i);
    assert.match(sys, /coverage\.answeredQuestionIds/);
    assert.match(sys, /without duplicating nextQuestions\[0\]\.prompt/);
    assert.match(sys, /good vs bad/);
    assert.match(sys, /legal advice/);

    const user = buildAdaptiveIntakeUserPrompt({
      caseTitle: "Client v. Northstar Logistics",
      jurisdiction: "ca-state",
      claimTypes: ["breach_of_contract"],
      narrative: "On March 18 in San Jose, CA, Northstar Logistics breached our contract.",
      priorMessages: [],
      questionCatalog: [
        { id: "incident_date", prompt: "When did it happen?", category: "facts" },
        { id: "damages_amount", prompt: "What damages?", category: "damages" },
      ],
      answeredIds: ["incident_date"],
      knownParties: ["Defendant: Northstar Logistics Private Limited"],
      knownFacts: ["Shipment delayed on March 18 in San Jose, CA"],
      uploadedDocuments: ["Signed-MSA.pdf (CONTRACT)"],
    });

    assert.match(user, /Already answered question ids: incident_date/);
    assert.match(user, /damages_amount/);
    assert.doesNotMatch(user, /"id":"incident_date"/);
    assert.match(user, /Northstar Logistics Private Limited/);
    assert.match(user, /Signed-MSA\.pdf/);
    assert.match(user, /max 3 at a time/);
  });
});
