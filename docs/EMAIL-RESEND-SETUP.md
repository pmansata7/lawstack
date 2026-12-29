# Branded Emails with Resend & Supabase Auth

Lawstack routes **all** authentication emails (Magic Link, Confirm Signup, Password Reset, Invite, Email Change, Reauthentication, Security Notices) and **all** product transactional emails (Welcome, Client Intake Invite, Client Intake Submitted, Matter Task Assigned, Draft Comment Mention) through **Resend** using a shared branded design system.

---

## 1. Exact Keys & Environment Variables Needed

Add these in **Vercel → Project Settings → Environment Variables** (Production & Preview) and in `.env.local` for local dev:

| Variable | Required | Where to get it |
|----------|----------|-----------------|
| `RESEND_API_KEY` | **Yes** | [Resend Dashboard → API Keys](https://resend.com/api-keys) → Create API Key (**Sending access**, starts with `re_`) |
| `EMAIL_FROM` | **Yes (prod)** | Your verified Resend domain, e.g. `Lawstack <no-reply@yourdomain.com>`. Defaults to `Lawstack <onboarding@resend.dev>` for testing. |
| `SUPABASE_AUTH_HOOK_SECRET` | **Yes (for Auth emails via webhook)** | Supabase Dashboard → **Authentication → Hooks → Send Email (HTTPS)** → **Generate Secret** (starts with `v1,whsec_...`) |
| `NEXT_PUBLIC_SITE_URL` | **Yes (prod)** | Your live app origin, e.g. `https://lawstack.vercel.app` (no trailing slash). Used for logo assets and `/auth/callback` links. |
| `EMAIL_REPLY_TO` | Optional | e.g. `support@yourdomain.com` |

> You do **not** need `SUPABASE_SERVICE_ROLE_KEY` for auth emails when using the Send Email Hook.

---

## 2. Verify Your Sending Domain in Resend

1. Open [Resend → Domains](https://resend.com/domains) → **Add Domain** (e.g. `mail.yourdomain.com` or `yourdomain.com`).
2. Add the DNS records (SPF, DKIM, DMARC) at your DNS provider and wait for **Verified**.
3. Set `EMAIL_FROM="Lawstack <no-reply@yourdomain.com>"` in Vercel.

---

## 3. Connect Supabase Auth Emails (Recommended: Send Email Hook)

This routes **Magic Link**, **Confirm Signup**, **Reset Password**, **Invite**, **Email Change**, and **Reauthentication** through `POST /api/auth/send-email` and sends them via Resend using the live code in `src/lib/email/templates.ts`.

1. Deploy Lawstack with `RESEND_API_KEY`, `EMAIL_FROM`, and `NEXT_PUBLIC_SITE_URL` set.
2. Open **Supabase Dashboard → Authentication → Hooks**.
3. Enable **Send Email Hook** and choose **HTTPS**:
   - **URI:** `https://<your-production-domain>/api/auth/send-email`
   - Click **Generate Secret** and copy the `v1,whsec_...` value.
4. Add that value as `SUPABASE_AUTH_HOOK_SECRET` in Vercel and redeploy.
5. In **Supabase Dashboard → Authentication → URL Configuration**, confirm:
   - **Site URL:** `https://<your-production-domain>`
   - **Redirect URLs** includes `https://<your-production-domain>/auth/callback` and `https://<your-production-domain>/**`.

### Alternative: Supabase Custom SMTP with Static Templates

If you already connected Resend as **Supabase Custom SMTP** and prefer pasting HTML templates directly in **Supabase Dashboard → Authentication → Email Templates**, ready-to-paste branded Go templates are generated in [`supabase/templates/`](../supabase/templates/):

- `magic_link.html` (Magic Link)
- `confirmation.html` (Confirm Signup)
- `recovery.html` (Reset Password)
- `invite.html` (Invite User)
- `email_change.html` (Change Email Address)
- `reauthentication.html` (Reauthentication)

Regenerate them anytime after editing `src/lib/email/` with:

```bash
npm run email:templates
```

---

## 4. Preview & Send Live Test Emails

Sign in as the super admin and visit **`/admin/emails`** (the **Emails** tab in the Admin console) to:

- Verify `RESEND_API_KEY`, `EMAIL_FROM`, and `SUPABASE_AUTH_HOOK_SECRET` status
- Copy your exact Supabase Send Email Hook URL
- Preview all 12 branded emails in Desktop, Mobile, Plain-Text, and Supabase SMTP HTML modes
- Send live test emails to any inbox via Resend
