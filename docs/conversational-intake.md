# Conversational client intake

## Faster, more conversational Talk (product checklist)

After you deploy intake latency + dialogue changes:

1. Open a **public intake link**, tap **Talk** (allow the mic).
2. You should **hear the welcome** within about a second (TTS prefetch on tab tap), see the **welcome in the transcript**, then the mic opens without an extra tap.
3. Speak a short narrative; the **first reply** should arrive sooner because case prefill and adaptive intake run **in parallel** when claim types were unknown.
4. Replies in the transcript should **acknowledge what you said**; if the model omits `assistantMessage`, fallbacks no longer repeat catalog question text verbatim (the formal question still appears in `nextQuestions` / spoken follow-up).
5. **Type** mode still works; transcript shows for Talk as soon as you switch tabs.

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
- UI: `PublicIntakeTranscript` on the public intake flow; Type mode uses a single **Your reply** field once the thread has started.
- Talk TTS: `INTAKE_TTS_MODEL` (default `tts-1-hd`), `INTAKE_TTS_VOICE`; routes under `/api/public/intake/[token]/voice/tts` and `.../tts/stream`.
- Talk STT: `POST .../voice/transcribe` (multipart `audio`); audio is sent to Whisper and not retained after transcription.

Phone intake speaks `spokenMessage` when present (Twilio `<Say>`), same as the browser Talk tab.

## Tier 1–2 roadmap (turn-based voice quality)

This tracks the **human-like intake voice** plan in the Grok Build Project store (`plans/human_like_intake_voice_2dd84507.plan.md`). Still **turn-based** (no Synthesia, no duplex voice-agent SaaS):

| Phase | Focus |
|-------|--------|
| Foundation | Transcript UI, `assistantMessage`, Talk auto-listen |
| Dialogue | Prompt few-shots, phone `<Say>` parity |
| Web STT/TTS | Whisper upload path, `tts-1-hd` + streaming playback |
| Hardening | Rate limits, privacy copy, observability |

**Tests:** `scripts/intake-transcript.test.mjs`, `scripts/adaptive-intake-parse.test.mjs`, `scripts/public-intake-turn-contract.test.mjs`.

**Observability (analytics events):**

| Event | Meaning |
|-------|---------|
| `intake.turn_latency_ms` | Server time for `runClientIntakeTurn` per POST |
| `intake.voice_stt_path` | `browser` (Talk Web Speech), `whisper` (server transcribe), or `typed` |
| `intake.tts_stream_ms` | TTS synthesis duration (`streamed: true` when chunked route is used) |