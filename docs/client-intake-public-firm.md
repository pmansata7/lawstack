# Public firm intake (stable `/start/[slug]` link)

## URL format

When public intake is enabled in **Settings → Organization**, clients use:

```text
https://<your-lawstack-host>/start/<intake-slug>
```

Example: `https://app.lawstack.example/start/smith-associates`

This is separate from per-matter token links (`/intake/<token>`), which lawyers still create from matters.

Clients can **upload documents** on the same `/intake/<token>` page **while intake is in progress** (and after submit). For public firm links and other standalone intakes, Lawstack provisions a private matter once the client saves their contact details so uploads have somewhere to land before submission; that matter stays hidden from the law firm until the client finishes intake. Matter-linked lawyer invites work the same way when the intake is already tied to an existing case. Files are stored as matter evidence and tagged with the intake link in metadata. Uploads require `SUPABASE_SERVICE_ROLE_KEY` on the deployment (server-side storage, no client login).

## Firm setup

1. Open **Settings → Organization**.
2. Choose a unique **Firm URL slug** (lowercase letters, numbers, hyphens; 3–63 characters).
3. Turn on **Public intake enabled**.
4. Copy the **Permanent intake URL** for your website, email signature, or QR code.

Firms do **not** need **Settings → AI** for client-facing intake. Public intake (typed answers, browser **Talk** / TTS, and phone) runs on **Lawstack platform credentials** configured in the deployment environment.

**Settings → AI** is for logged-in firm tools (drafting, analysis inside the workspace).

When the deployment has Twilio voice configured, the Organization card may show the shared platform phone number. Each client session gets its own voice PIN (Talk tab and phone intake).

## How sessions work

- Visiting `/start/<slug>` does **not** create an intake or firm invitation on page load. Prospective clients first enter their name, email, and phone number.
- Once contact details are submitted, Lawstack creates a private draft link valid for **30 days** (persisted in an httpOnly browser cookie) and **emails the client** their private continuation link (`/intake/<token>`).
- Unfinished public intake drafts are **never shown** to the law firm as invitations or matters. The firm only receives the intake once the client completes and submits all details.
- **7 days before the 30-day window expires**, a daily scheduled job (`/api/cron/public-intake-lifecycle`) emails the client letting them know their intake link and details will be deleted so they can choose to submit or ignore it. After 30 days, unfinished drafts are permanently deleted automatically.
- After a client **completes** intake, revisiting `/start/<slug>` in the same browser reopens that **same submitted intake** for document uploads (instead of creating a second intake), with an explicit **Start a new intake** option if the client has a separate matter.
- Attorneys can also reuse any submitted intake link for document uploads from a matter's **Facts & Evidence** page or **Workspace → Client intake → Submitted** (copying, renewing if expired, or emailing the upload link without creating a second intake).
- Rate limits apply to creating new sessions and to public metadata endpoints.

## Reopening an intake requires an emailed code

An intake link (`/intake/<token>`) alone is not enough to reopen an intake that has already been opened.

- The **first time** an intake with an email on file is opened in a browser, it is marked as *started*. That tab stays signed in while it is open, including on refresh.
- **Closing the tab locks the intake.** Opening the link again — from an email, a bookmark, the firm's `/start/<slug>` page, or the copied upload link — shows a code screen, whether the intake is still in progress or already submitted.
- The client chooses **Email me the code**. A six-digit code is sent to the email address on file for the intake. It works once and expires after 10 minutes.
- Entering the code reopens the intake in that tab.

Details:

- The signed-in state is held by the tab only (browser `sessionStorage`), so another tab, device, or browser profile always needs the code.
- A new code can be requested once a minute. Each code allows five wrong attempts before it must be replaced.
- Links with **no email on file are never locked**, because there is nowhere to send the code. They stay open until contact details are saved, and are locked from then on.
- Phone intake is unaffected: it is already protected by its own PIN.
- Code emails need `RESEND_API_KEY`. Without it, clients see a "couldn't email your code" error. For local development only, the page shows the code directly when no email provider is configured.
- If platform AI keys are missing on the deployment, clients see a friendly unavailable message (operators must set env keys — see below).

## Operator / deployment env

Public client intake uses **server environment variables only** (not per-firm API keys):

| Capability | Env vars |
|------------|----------|
| Intake logic (text + Talk) | Super Admin or env: `OPENROUTER_API_KEY` (platform default when `AI_PROVIDER` unset), optional `AI_PROVIDER` / `AI_MODEL`, `ANTHROPIC_API_KEY`, AWS Bedrock |
| Browser Talk TTS | `CARTESIA_API_KEY`. Optional `INTAKE_VOICE_PROVIDER=cartesia`, `INTAKE_CARTESIA_MODEL` / `INTAKE_CARTESIA_VOICE_ID` |
| Browser Talk STT | `CARTESIA_API_KEY` (ink-whisper) — audio is transcribed and not stored |
| Phone intake | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER`, `TWILIO_WEBHOOK_BASE_URL` (or `NEXT_PUBLIC_SITE_URL` / `VERCEL_URL`) |

## Lawyer inbox

Open **Workspace → Client intake** (`/dashboard/intake`) to manage firm invitations and completed submissions:

- **Invitations** shows only intake links initiated by your law firm (`LAWYER` invites) — unfinished public link drafts never appear here.
- **Submitted** shows completed submissions (both from your public firm link with badge **Public link**, and from lawyer-created client links) once all details have been submitted.
- Submission timestamps and links to the matter created or updated by intake.

Completed standalone intakes automatically create a matter and attach the intake session.

## Conversational intake and voice privacy

Public intake is **turn-based**: each client utterance (typed or spoken) becomes text, runs through the same adaptive intake engine, and returns a short **assistant** reply plus an on-screen **transcript**. See [conversational-intake.md](./conversational-intake.md).

**Browser Talk** uses the device microphone with built-in speech recognition, or server TTS for spoken replies when Cartesia TTS is configured. **Phone** uses Twilio gather + TTS with the same adaptive turns.

**Voice audio retention:** microphone audio sent for server transcription (Cartesia path, when enabled) is processed to produce text and is **not** stored as a long-term recording on Lawstack. Operators should document any third-party processor retention (Cartesia, Twilio) in their privacy notices. Spoken replies use ephemeral TTS buffers (no client-downloadable recording archive in the intake product path).

**Telemetry:** deployments log anonymized intake metrics (`intake.turn_latency_ms`, `intake.voice_stt_path`, `intake.tts_stream_ms`) on the firm organization for operational tuning — not shared with the client.