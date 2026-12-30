import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildPublicIntakeTurnResponse } from "../src/lib/client-intake/public-turn-response.ts";
import {
  parsePublicIntakeVoiceSttPath,
  resolveIntakeVoiceSttPathForTelemetry,
} from "../src/lib/client-intake/public-turn-request.ts";
import {
  intakeMessagesAfterTurn,
  intakeTranscriptFromMessages,
  resolveIntakeAssistantMessage,
} from "../src/lib/client-intake/resolve-assistant-message.ts";

describe("public intake turn contract", () => {
  it("buildPublicIntakeTurnResponse exposes assistantMessage and transcript", () => {
    const body = buildPublicIntakeTurnResponse({
      complete: false,
      nextQuestions: [{ id: "q1", prompt: "When?" }],
      evidenceRequests: [],
      progress: 40,
      assistantMessage: "Thanks for explaining that.",
      spokenMessage: "Thanks for explaining that.",
      transcript: [
        { role: "assistant", text: "Welcome." },
        { role: "user", text: "They never paid." },
        { role: "assistant", text: "Thanks for explaining that." },
      ],
    });
    assert.equal(body.assistantMessage, "Thanks for explaining that.");
    assert.equal(body.transcript.length, 3);
    assert.equal(body.transcript[2].role, "assistant");
    assert.ok("nextQuestions" in body && "progress" in body);
  });

  it("persists assistant line on the session message list", () => {
    const { messages, assistantMessage } = intakeMessagesAfterTurn(
      [{ role: "user", content: "Narrative: Invoice was unpaid." }],
      {
        userContent: null,
        parsed: { assistantMessage: "Understood. Who was involved?" },
        nextQuestions: [{ id: "who", prompt: "Who was involved?" }],
        complete: false,
      },
    );
    assert.equal(assistantMessage, "Understood. Who was involved?");
    assert.equal(messages.at(-1)?.role, "assistant");
    assert.equal(messages.at(-1)?.content, assistantMessage);
    const transcript = intakeTranscriptFromMessages(messages);
    assert.equal(transcript.at(-1)?.text, assistantMessage);
  });

  it("allowlists voiceSttPath from POST body", () => {
    assert.equal(parsePublicIntakeVoiceSttPath("browser"), "browser");
    assert.equal(parsePublicIntakeVoiceSttPath("whisper"), "whisper");
    assert.equal(parsePublicIntakeVoiceSttPath("typed"), undefined);
    assert.equal(parsePublicIntakeVoiceSttPath({}), undefined);
  });

  it("defaults telemetry STT path to typed when client omits hint", () => {
    assert.equal(resolveIntakeVoiceSttPathForTelemetry({}), "typed");
    assert.equal(
      resolveIntakeVoiceSttPathForTelemetry({ voiceSttPath: "browser" }),
      "browser",
    );
    assert.equal(resolveIntakeVoiceSttPathForTelemetry({ fromVoice: true }), "browser");
    assert.equal(
      resolveIntakeVoiceSttPathForTelemetry({ fromVoice: true, voiceSttPath: "whisper" }),
      "whisper",
    );
  });

  it("falls back conversationally when model omits assistantMessage", () => {
    const line = resolveIntakeAssistantMessage(
      {},
      [{ id: "x", prompt: "What amount is at stake?" }],
      false,
    );
    assert.doesNotMatch(line, /one more question for you below/i);
    assert.match(line, /amount is at stake\?/i);
  });
});