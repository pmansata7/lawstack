# Public firm intake (stable `/start/[slug]` link)

## URL format

When public intake is enabled in **Settings → Organization**, clients use:

```text
https://<your-lawstack-host>/start/<intake-slug>
```

Example: `https://app.lawstack.example/start/smith-associates`

This is separate from per-matter token links (`/intake/<token>`), which lawyers still create from matters.

## Firm setup

1. Open **Settings → AI** and add **your firm's** AI provider API key (required for any client intake — typed or Talk). For spoken replies in the **Talk** tab, choose **OpenAI** as the provider so TTS can use your key.
2. Open **Settings → Organization**.
3. Choose a unique **Firm URL slug** (lowercase letters, numbers, hyphens; 3–63 characters).
4. Turn on **Public intake enabled**.
5. Copy the **Permanent intake URL** for your website, email signature, or QR code.
6. **Optional phone intake:** in the same Organization card, add your firm's **Twilio** account SID, auth token, and phone number. Point that number's voice webhook to your Lawstack deployment (`/api/twilio/voice/intake`). Each client session gets a voice PIN (Talk tab and phone).

Lawstack does **not** use platform-wide API keys for client intake. If AI is not configured for your firm, clients see that intake is not available yet.

## How sessions work

- Visiting `/start/<slug>` starts or resumes an in-progress intake for that browser (httpOnly cookie).
- After a client **completes** intake, the next visit starts a **new** submission.
- Rate limits apply to creating new sessions and to public metadata endpoints.

## Lawyer inbox

Open **Workspace → Client intake** (`/dashboard/intake`) to see:

- Submissions from the public firm link (badge: **Public link**)
- Submissions from lawyer-created client links
- Status (not started, in progress, submitted) and links to the matter when intake created one

Completed standalone intakes automatically create a matter and attach the intake session.