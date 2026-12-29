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

- Adaptive JSON includes `assistantMessage` (`src/lib/ai/adaptive-intake-prompts.ts`).
- Transcript formatting: `src/lib/client-intake/transcript.ts`.
- UI: `PublicIntakeTranscript` on the public intake flow.