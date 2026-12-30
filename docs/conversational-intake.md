# Conversational client intake

## What clients experience

Public intake (`/intake/<token>` and firm `/start/<slug>` links) is **turn-based conversation**:

1. Client speaks or types in natural language.
2. Platform AI (**server env** `OPENROUTER_API_KEY` / `OPENAI_API_KEY` / intake provider — not per-firm keys) acknowledges and asks the next adaptive question, streaming the reply in real time.
3. A **conversational transcript** shows the thread (voice and type share the same backend).

Phone intake uses the same adaptive logic via **Twilio** gather + TTS.

## Do you need Synthesia or a “voice agent” SaaS?

**No, for conversational legal intake.**

| Approach | Fit |
|----------|-----|
| **Synthesia** (video avatar) | Marketing / explainer video — not live, two-way intake. |
| **Lawstack Talk tab** | Browser speech recognition (with Cartesia/Whisper fallback) → streaming intake turns → progressive Cartesia/OpenAI TTS playback. Good for guided Q&A. |
| **Twilio phone** | Same turns over PSTN. |
| **Realtime voice agent** (OpenAI Realtime, Vapi, Retell, etc.) | Optional later if you want **full-duplex** interruptible speech and sub-second latency. Adds cost, compliance review, and ops. |

Default product path: improve **turn-based** conversation (streaming transcript, warm `assistantMessage`, auto-listen on Talk) on existing stack — no new vendor required.

## Implementation notes

- Adaptive JSON outputs `assistantMessage` first (`src/lib/ai/adaptive-intake-prompts.ts`) so `StreamingJsonStringFieldExtractor` (`src/lib/ai/stream-json-field.ts`) streams conversational tokens live while facts, timeline, and `nextQuestions` finish generating in a single LLM call per turn.
- Parsing: `src/lib/adaptive-intake/parse-adaptive-turn.ts`; resolution: `src/lib/client-intake/assistant-message.ts` and `resolve-assistant-message.ts` (tests).
- Transcript formatting: `src/lib/client-intake/transcript.ts`.
- POST turn API supports Server-Sent Events (`Accept: text/event-stream` or `{ stream: true }`) emitting `delta`, `assistant_done`, and `done` events (`src/lib/client-intake/intake-sse.ts`), while preserving JSON responses for non-streaming callers (`buildPublicIntakeTurnResponse` in `public-turn-response.ts`).
- Page load hydration: `/intake/[token]` and returning `/start/[slug]` sessions hydrate `initialMeta` on the server; `POST /api/public/firm-intake/[slug]` returns `{ token, meta }` in one round trip.
- UI: conversation-first chat sheet inside `PublicIntakeChrome` (`PublicIntakeFlow` + `PublicIntakeTranscript`) with instant optimistic user messages, live streaming replies, pinned Enter-to-send composer, and integrated Talk mode.
- Talk TTS: Cartesia when `CARTESIA_API_KEY` is set (`INTAKE_CARTESIA_MODEL`, `INTAKE_CARTESIA_VOICE_ID`); OpenAI fallback via `INTAKE_TTS_MODEL` / `INTAKE_TTS_VOICE`. Routes: `/api/public/intake/[token]/voice/tts` and `.../tts/stream`, with progressive MediaSource playback starting on the first MP3 chunk and early prefetch triggered on `assistant_done`.
- Talk STT: prefers live browser Web Speech Recognition (`interimResults: true`) with automatic server fallback (`POST .../voice/transcribe` via Cartesia/Whisper); audio is not retained after transcription.

Phone intake speaks `spokenMessage` when present (Twilio `<Play>` / `<Say>`), same as the browser Talk tab.

## Tier 1–2 roadmap (turn-based voice quality)

This tracks the **human-like intake voice** plan in the Grok Build Project store (`plans/human_like_intake_voice_2dd84507.plan.md`). Still **turn-based** (no Synthesia, no duplex voice-agent SaaS):

| Phase | Focus |
|-------|--------|
| Foundation | Transcript UI, `assistantMessage`, Talk auto-listen |
| Dialogue | Prompt few-shots, phone `<Say>` parity |
| Web STT/TTS | Whisper/Cartesia upload path, Cartesia/OpenAI TTS + streaming playback |
| Hardening | Rate limits, privacy copy, observability |

**Tests:** `scripts/intake-transcript.test.mjs`, `scripts/adaptive-intake-parse.test.mjs`, `scripts/public-intake-turn-contract.test.mjs`, `scripts/intake-assistant-message.test.mjs`, `scripts/conversational-intake-streaming.test.mjs`.

## What we shipped (PM summary)

| Area | Before | After (client-visible) |
|------|--------|-------------------------|
| **First reply wait** | Two LLM calls in series (case prefill, then adaptive) on the first narrative turn. | Adaptive reply streams live while `casePrefill` runs concurrently (deferred via `after()` if slower) — and follow-up turns run a single LLM call instead of two. |
| **Talk tab start** | Static welcome in transcript only; mic waited for a tap or long spoken disclaimer. | Tapping **Talk** starts listening immediately inside the user gesture; replies stream text and begin progressive TTS audio on the first chunk. |
| **Transcript** | Static form layout; no optimistic user bubble or live streaming. | Live conversational thread with instant optimistic user messages, streaming assistant tokens, and Enter-to-send composer. |
| **Tone when AI omits a reply line** | Fallback stitched catalog text: “Thanks for sharing that. [exact form question]” or repeated a generic “one more question below” stub. | Resilient JSON/partial-turn recovery + retry prevents silent fallbacks; when fallback is ever needed, it asks a natural conversational question right in the thread and audits already-mentioned details so answered topics are skipped. |

**How to verify manually**

1. Open a fresh public intake link → confirm warm opening message in the conversation thread.
2. Send a message with Enter → confirm instant optimistic message and live streaming reply.
3. Tap **Talk** → confirm mic opens immediately and replies speak progressively as audio streams.

**Engineering notes:** `runStandaloneClientIntakeTurn` in `service.ts`; `intake.turn_latency_ms` events may include `casePrefillMs`, `adaptiveMs`, and `parallelFirstTurn` for dashboards.

**Observability (analytics events):**

| Event | Meaning |
|-------|---------|
| `intake.turn_latency_ms` | Server time for `runClientIntakeTurn` per POST |
| `intake.voice_stt_path` | `browser` (Talk Web Speech), `whisper` (server transcribe), or `typed` |
| `intake.tts_stream_ms` | TTS synthesis duration (`streamed: true` when chunked route is used) |