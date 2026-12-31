# Public firm intake (stable `/start/[slug]` link)

## URL format

When public intake is enabled in **Settings → Organization**, clients use:

```text
https://<your-lawstack-host>/start/<intake-slug>
```

Example: `https://app.lawstack.example/start/smith-associates`

This is separate from per-matter token links (`/intake/<token>`), which lawyers still create from matters.

When a client link is tied to an existing matter, clients can **upload documents** on the same `/intake/<token>` page (during or after intake). Files are stored as matter evidence and tagged with the intake link in metadata. Uploads require `SUPABASE_SERVICE_ROLE_KEY` on the deployment (server-side storage, no client login).

## Firm setup

1. Open **Settings → Organization**.
2. Choose a unique **Firm URL slug** (lowercase letters, numbers, hyphens; 3–63 characters).
3. Turn on **Public intake enabled**.
4. Copy the **Permanent intake URL** for your website, email signature, or QR code.

Firms do **not** need **Settings → AI** for client-facing intake. Public intake (typed answers, browser **Talk** / TTS, and phone) runs on **Lawstack platform credentials** configured in the deployment environment.

**Settings → AI** is for logged-in firm tools (drafting, analysis inside the workspace).

When the deployment has Twilio voice configured, the Organization card may show the shared platform phone number. Each client session gets its own voice PIN (Talk tab and phone intake).

## How sessions work

- Visiting `/start/<slug>` starts or resumes an in-progress intake for that browser (httpOnly cookie).
- After a client **completes** intake, revisiting `/start/<slug>` in the same browser reopens that **same submitted intake** for document uploads (instead of creating a second intake), with an explicit **Start a new intake** option if the client has a separate matter.
- Attorneys can also reuse any submitted intake link for document uploads from a matter's **Facts & Evidence** page or **Workspace → Client intake → Submitted** (copying, renewing if expired, or emailing the upload link without creating a second intake).
- Rate limits apply to creating new sessions and to public metadata endpoints.
- If platform AI keys are missing on the deployment, clients see a friendly unavailable message (operators must set env keys — see below).

## Operator / deployment env

Public client intake uses **server environment variables only** (not per-firm API keys):

| Capability | Env vars |
|------------|----------|
| Intake logic (text + Talk) | Super Admin or env: `OPENROUTER_API_KEY` (platform default when `AI_PROVIDER` unset), optional `AI_PROVIDER` / `AI_MODEL`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` |
| Browser Talk TTS | `CARTESIA_API_KEY` (preferred); fallback `OPENAI_API_KEY`. Optional `INTAKE_TTS_PROVIDER`, `INTAKE_CARTESIA_MODEL` / `INTAKE_CARTESIA_VOICE_ID`, or OpenAI `INTAKE_TTS_MODEL` / `INTAKE_TTS_VOICE` |
| Browser Talk STT | `CARTESIA_API_KEY` (ink-whisper) preferred; fallback OpenAI Whisper — audio is transcribed and not stored |
| Phone intake | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER`, `TWILIO_WEBHOOK_BASE_URL` (or `NEXT_PUBLIC_SITE_URL` / `VERCEL_URL`) |

## Lawyer inbox

Open **Workspace → Client intake** (`/dashboard/intake`) to see completed submissions:

- Completed submissions from the public firm link (badge: **Public link**)
- Completed submissions from lawyer-created client links
- Submission timestamps and links to the matter created or updated by intake

Completed standalone intakes automatically create a matter and attach the intake session.

## Conversational intake and voice privacy

Public intake is **turn-based**: each client utterance (typed or spoken) becomes text, runs through the same adaptive intake engine, and returns a short **assistant** reply plus an on-screen **transcript**. See [conversational-intake.md](./conversational-intake.md).

**Browser Talk** uses the device microphone with built-in speech recognition, or server TTS for spoken replies when Cartesia or OpenAI TTS is configured. **Phone** uses Twilio gather + TTS with the same adaptive turns.

**Voice audio retention:** microphone audio sent for server transcription (Cartesia or OpenAI path, when enabled) is processed to produce text and is **not** stored as a long-term recording on Lawstack. Operators should document any third-party processor retention (Cartesia, OpenAI, Twilio) in their privacy notices. Spoken replies use ephemeral TTS buffers (no client-downloadable recording archive in the intake product path).

**Telemetry:** deployments log anonymized intake metrics (`intake.turn_latency_ms`, `intake.voice_stt_path`, `intake.tts_stream_ms`) on the firm organization for operational tuning — not shared with the client.