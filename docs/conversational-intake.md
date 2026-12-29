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
| **Lawstack Talk tab** | MediaRecorder → Whisper (when platform TTS is configured) or browser speech → text turns → OpenAI intake → `spokenMessage` / streaming TTS playback. Good for guided Q&A. |
| **Twilio phone** | Same turns over PSTN. |
| **Realtime voice agent** (OpenAI Realtime, Vapi, Retell, etc.) | Optional later if you want **full-duplex** interruptible speech and sub-second latency. Adds cost, compliance review, and ops. |

Default product path: improve **turn-based** conversation (transcript, warm `assistantMessage`, auto-listen on Talk) on existing stack — no new vendor required.

## Implementation notes

- Adaptive JSON includes `assistantMessage` and optional `spokenMessage` (`src/lib/ai/adaptive-intake-prompts.ts`).
- Resolution helpers: `src/lib/client-intake/assistant-message.ts`.
- Transcript formatting: `src/lib/client-intake/transcript.ts`.
- UI: `PublicIntakeTranscript` on the public intake flow; Type mode uses a single **Your reply** field once the thread has started.
- Talk TTS: `INTAKE_TTS_MODEL` (default `tts-1-hd`), `INTAKE_TTS_VOICE`; routes under `/api/public/intake/[token]/voice/tts` and `.../tts/stream`.
- Talk STT: `POST .../voice/transcribe` (multipart `audio`); audio is sent to Whisper and not retained after transcription.

Phone intake speaks `spokenMessage` when present (Twilio `<Say>`), same as the browser Talk tab.