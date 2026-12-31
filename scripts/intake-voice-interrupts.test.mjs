import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { resolveAdaptiveTurnState } from "../src/lib/adaptive-intake/resolve-turn-state.ts";
import { getIntakeQuestionsForClaims } from "../src/lib/legal/intake-requirements.ts";
import { buildAdaptiveIntakeSystemPrompt } from "../src/lib/ai/adaptive-intake-prompts.ts";
import { consumeIntakeSseStream } from "../src/lib/client-intake/intake-sse.ts";
import {
  computeRmsEnergy,
  createBargeInState,
  createListeningVadState,
  shouldPreferServerStt,
  stepBargeInDetector,
  stepListeningVad,
} from "../src/lib/client-intake/voice-vad.ts";

const root = process.cwd();
const read = (rel) => readFileSync(path.join(root, rel), "utf8");
const baseCatalog = getIntakeQuestionsForClaims([]);

describe("resolveAdaptiveTurnState — corrections & interruptions", () => {
  it("keeps pendingQuestionId open when the client corrects an earlier fact instead of answering it", () => {
    const priorAnswered = [
      "incident_date",
      "venue_facts",
      "opposing_identity",
      "damages_amount",
    ];
    const resolved = resolveAdaptiveTurnState({
      parsed: {
        complete: false,
        assistantMessage:
          "Thanks for clarifying — I've updated the city to San Jose, California. Do you have any emails, letters, or performance reviews that support your claim?",
        nextQuestions: [
          {
            id: "key_documents",
            prompt: "What documents or messages support your version?",
          },
        ],
        coverage: {
          answeredQuestionIds: priorAnswered,
          missingCategories: ["evidence"],
        },
      },
      catalog: baseCatalog,
      answeredIds: priorAnswered,
      pendingQuestionId: "key_documents",
    });

    assert.equal(resolved.complete, false);
    assert.equal(resolved.nextQuestions.length, 1);
    assert.equal(resolved.nextQuestions[0].id, "key_documents");
    assert.equal(resolved.nextCoverage.answeredQuestionIds.includes("key_documents"), false);
  });

  it("marks pendingQuestionId answered when the model moves on to the next question", () => {
    const resolved = resolveAdaptiveTurnState({
      parsed: {
        complete: false,
        assistantMessage: "Got it, San Jose, California. Who was the employer?",
        nextQuestions: [
          { id: "opposing_identity", prompt: "Who is the opposing party?" },
        ],
        coverage: {
          answeredQuestionIds: ["incident_date"],
          missingCategories: ["parties"],
        },
      },
      catalog: baseCatalog,
      answeredIds: ["incident_date"],
      pendingQuestionId: "venue_facts",
    });

    assert.equal(resolved.complete, false);
    assert.equal(resolved.nextCoverage.answeredQuestionIds.includes("venue_facts"), true);
    assert.equal(resolved.nextQuestions[0].id, "opposing_identity");
  });
});

describe("voice-vad — server STT preference, silence auto-stop, and hands-free barge-in", () => {
  it("prefers server STT (Cartesia/Whisper) whenever configured with MediaRecorder", () => {
    assert.equal(
      shouldPreferServerStt({ sttAvailable: true, hasMediaRecorder: true }),
      true,
    );
    assert.equal(
      shouldPreferServerStt({ sttAvailable: false, hasMediaRecorder: true }),
      false,
    );
    assert.equal(
      shouldPreferServerStt({ sttAvailable: true, hasMediaRecorder: false }),
      false,
    );
  });

  it("computes normalized RMS energy for silent and loud buffers", () => {
    const silence = new Uint8Array(64).fill(128);
    assert.equal(computeRmsEnergy(silence), 0);

    const loud = new Uint8Array(64).map((_, i) => (i % 2 === 0 ? 192 : 64));
    assert.ok(computeRmsEnergy(loud) > 0.45);

    const floats = new Float32Array([0.1, -0.1, 0.1, -0.1]);
    assert.ok(Math.abs(computeRmsEnergy(floats) - 0.1) < 1e-6);
  });

  it("waits for speech onset, then auto-stops after continuous silence", () => {
    let state = createListeningVadState(0);
    // Initial 3s of silence before user begins speaking should NOT stop early
    for (let t = 100; t <= 3000; t += 100) {
      const step = stepListeningVad(state, 0.004, t);
      state = step.state;
      assert.equal(step.action, "continue");
    }
    assert.equal(state.hasSpeech, false);

    // User speaks for 400ms
    for (let t = 3100; t <= 3500; t += 100) {
      const step = stepListeningVad(state, 0.06, t);
      state = step.state;
      assert.equal(step.action, "continue");
    }
    assert.equal(state.hasSpeech, true);

    // Brief 600ms pause then resumes speaking -> resets silence timer
    for (let t = 3600; t <= 4200; t += 100) {
      const step = stepListeningVad(state, 0.005, t);
      state = step.state;
      assert.equal(step.action, "continue");
    }
    state = stepListeningVad(state, 0.05, 4300).state;
    assert.equal(state.silenceStartedAtMs, null);

    // Continuous silence for >= 1250ms triggers stop_and_send
    let action = "continue";
    for (let t = 4400; t <= 6000; t += 100) {
      const step = stepListeningVad(state, 0.005, t);
      state = step.state;
      action = step.action;
      if (action === "stop_and_send") break;
    }
    assert.equal(action, "stop_and_send");
  });

  it("triggers barge-in only after grace window and sustained speech above threshold", () => {
    let state = createBargeInState(0);

    // Loud noise during initial 400ms grace window must NOT self-trigger
    for (let t = 60; t <= 360; t += 60) {
      const res = stepBargeInDetector(state, 0.12, t);
      state = res.state;
      assert.equal(res.triggered, false);
    }

    // Short 120ms bump after grace window must NOT trigger
    state = stepBargeInDetector(state, 0.09, 500).state;
    let res = stepBargeInDetector(state, 0.09, 620);
    state = res.state;
    assert.equal(res.triggered, false);

    // Drop below threshold resets hold timer
    res = stepBargeInDetector(state, 0.01, 680);
    state = res.state;
    assert.equal(res.triggered, false);
    assert.equal(state.aboveSinceMs, null);

    // Sustained speech >= 220ms above threshold triggers barge-in
    state = stepBargeInDetector(state, 0.08, 800).state;
    state = stepBargeInDetector(state, 0.08, 920).state;
    res = stepBargeInDetector(state, 0.08, 1050);
    assert.equal(res.triggered, true);
  });
});

describe("SSE abort & voice interrupt wiring", () => {
  it("aborts consumeIntakeSseStream immediately with AbortError when signal fires", async () => {
    const controller = new AbortController();
    const stream = new ReadableStream({
      start() {
        // Never closes on its own (simulates slow LLM stream).
      },
    });

    setTimeout(() => controller.abort(), 15);
    await assert.rejects(
      () => consumeIntakeSseStream(stream, { signal: controller.signal }),
      (err) => err instanceof Error && err.name === "AbortError",
    );
  });

  it("includes interruption, correction, and garbled-STT rules in the adaptive system prompt", () => {
    const sys = buildAdaptiveIntakeSystemPrompt("PLAINTIFF");
    assert.match(sys, /Interruptions, corrections/i);
    assert.match(sys, /NEVER guess or invent/i);
  });

  it("wires barge-in, server STT preference, and cancelTurn into public intake UI", () => {
    const voicePanel = read("src/components/client-intake/public-intake-voice-panel.tsx");
    const hook = read("src/components/client-intake/use-public-intake.ts");
    const flow = read("src/components/client-intake/public-intake-flow.tsx");
    assert.match(voicePanel, /shouldPreferServerStt/);
    assert.match(voicePanel, /stepBargeInDetector/);
    assert.match(voicePanel, /stepListeningVad/);
    assert.match(voicePanel, /interruptAndListen/);
    assert.match(voicePanel, /onCancelTurn/);
    assert.match(hook, /cancelTurn/);
    assert.match(flow, /onCancelTurn=\{cancelTurn\}/);
  });
});
