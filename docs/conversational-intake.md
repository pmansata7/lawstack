# Conversational client intake

## What clients experience

Public intake (`/intake/<token>` and firm `/start/<slug>` links) is **turn-based conversation**:

1. Client speaks or types in natural language.
2. Platform AI (**server env** `OPENAI_API_KEY` / intake provider — not per-firm keys) acknowledges and asks the next adaptive question.
3. A **chat transcript** shows the thread (voice and type share the same backend).

Phone intake uses the same adaptive logic via **Twilio** gather + TTS.

## Do you need Synthesia or a “voice agent” SaaS?

**No, for conversational legal intake.**

| Approach | Fit |
|----------|-----|
| **Synthesia** (video avatar) | Marketing / explainer video — not live, two-way intake. |
| **Lawstack Talk tab** | Browser speech recognition → text turns → OpenAI intake → TTS playback. Good for guided Q&A. |
| **Twilio phone** | Same turns over PSTN. |
| **Realtime voice agent** (OpenAI Realtime, Vapi, Retell, etc.) | Optional later if you want **full-duplex** interruptible speech and sub-second latency. Adds cost, compliance review, and ops. |

Default product path: improve **turn-based** conversation (transcript, warm `assistantMessage`, auto-listen on Talk) on existing stack — no new vendor required.

## Implementation notes

- Adaptive JSON includes `assistantMessage` and optional `spokenMessage` (`src/lib/ai/adaptive-intake-prompts.ts`).
- Parsing: `src/lib/adaptive-intake/parse-adaptive-turn.ts`; resolution: `src/lib/client-intake/assistant-message.ts` and `resolve-assistant-message.ts` (tests).
- Transcript formatting: `src/lib/client-intake/transcript.ts`.
- POST turn API returns `assistantMessage`, `spokenMessage`, and `transcript` (`buildPublicIntakeTurnResponse` in `public-turn-response.ts`).
- UI: mode picker (**Talk** / **Type**) comes first; `PublicIntakeTranscript` shows a labeled **Your intake so far** thread (not chat bubbles) only after the first turn. Type mode uses a single reply field once follow-ups begin.
- Talk TTS: Cartesia when `CARTESIA_API_KEY` is set (`INTAKE_CARTESIA_MODEL`, `INTAKE_CARTESIA_VOICE_ID`); OpenAI fallback via `INTAKE_TTS_MODEL` / `INTAKE_TTS_VOICE`. Routes: `/api/public/intake/[token]/voice/tts` and `.../tts/stream`.
- Talk STT: `POST .../voice/transcribe` (multipart `audio`); audio is sent to Whisper and not retained after transcription.

Phone intake speaks `spokenMessage` when present (Twilio `<Say>`), same as the browser Talk tab.

## Tier 1–2 roadmap (turn-based voice quality)

This tracks the **human-like intake voice** plan in the Grok Build Project store (`plans/human_like_intake_voice_2dd84507.plan.md`). Still **turn-based** (no Synthesia, no duplex voice-agent SaaS):

| Phase | Focus |
|-------|--------|
| Foundation | Transcript UI, `assistantMessage`, Talk auto-listen |
| Dialogue | Prompt few-shots, phone `<Say>` parity |
| Web STT/TTS | Whisper upload path, Cartesia/OpenAI TTS + streaming playback |
| Hardening | Rate limits, privacy copy, observability |

**Tests:** `scripts/intake-transcript.test.mjs`, `scripts/adaptive-intake-parse.test.mjs`, `scripts/public-intake-turn-contract.test.mjs`, `scripts/intake-assistant-message.test.mjs`.

## What we shipped (PM summary)

| Area | Before | After (client-visible) |
|------|--------|-------------------------|
| **First reply wait** | Two LLM calls in series (case prefill, then adaptive) on the first narrative turn. | Same two calls run **in parallel** on the first turn — wall-clock time is roughly the **slower** of the two, not the sum (~40–50% faster server time in typical runs). |
| **Talk tab start** | Static welcome in transcript only; mic waited for a tap with no spoken greeting. | Tapping **Talk** prefetches/plays the firm welcome (`intakeOpeningSpeech`), then **auto-starts listening** after it finishes (user gesture unlocks audio). |
| **Transcript** | Thread could look empty before the first server turn in edge cases. | Onboarding copy lives in the form (no faux chat bubble); transcript appears after the first turn. |
| **Tone when AI omits a reply line** | Fallback stitched catalog text: “Thanks for sharing that. [exact form question]”. | Fallback is a short **lead-in** only; the formal question stays in `nextQuestions` / Type UI — less “form filling”. |

**How to verify manually**

1. Open a fresh public intake link → confirm welcome in transcript before Continue.
2. Tap **Talk** → hear welcome TTS (if configured) → mic opens without an extra tap.
3. Submit first narrative → assistant transcript line should sound conversational, not duplicate the next question verbatim from fallback.

**Engineering notes:** `runStandaloneClientIntakeTurn` in `service.ts`; `intake.turn_latency_ms` events may include `casePrefillMs`, `adaptiveMs`, and `parallelFirstTurn` for dashboards.

**Observability (analytics events):**

| Event | Meaning |
|-------|---------|
| `intake.turn_latency_ms` | Server time for `runClientIntakeTurn` per POST |
| `intake.voice_stt_path` | `browser` (Talk Web Speech), `whisper` (server transcribe), or `typed` |
| `intake.tts_stream_ms` | TTS synthesis duration (`streamed: true` when chunked route is used) |