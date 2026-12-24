# Public firm intake (stable `/start/[slug]` link)

## URL format

When public intake is enabled in **Settings → Organization**, clients use:

```text
https://<your-lawstack-host>/start/<intake-slug>
```

Example: `https://app.lawstack.example/start/smith-associates`

This is separate from per-matter token links (`/intake/<token>`), which lawyers still create from matters.

## Firm setup

1. Open **Settings → Organization**.
2. Choose a unique **Firm URL slug** (lowercase letters, numbers, hyphens; 3–63 characters).
3. Turn on **Public intake enabled**.
4. Copy the **Permanent intake URL** for your website, email signature, or QR code.
5. If Twilio voice is configured for the deployment, the same settings card shows the shared firm phone number. Each client session gets its own voice PIN (Talk tab and phone intake).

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