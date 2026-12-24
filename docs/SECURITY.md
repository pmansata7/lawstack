# Security — Lawstack

Practical threat model for engineering and **Cloud Agents**. Not a formal audit.

## Assets

| Asset | Location | Sensitivity |
|-------|----------|-------------|
| Case facts, drafts, comments | Postgres (Prisma) + Supabase RLS | High — client matter data |
| Evidence files | Supabase Storage (`evidence` bucket) | High |
| User / org accounts | Supabase Auth | High |
| Org AI provider keys | Encrypted/stored per org settings | Critical |
| Platform secrets | Vercel env, GitHub Actions secrets | Critical |

## Trust boundaries

1. **Browser (researcher)** — Supabase session; org-scoped RLS on data APIs.
2. **Server routes / actions** — Must resolve org membership before reads/writes.
3. **Cron** — `GET /api/cron/supabase-heartbeat` uses `CRON_SECRET` when set (`vercel.json`).
4. **Cloud Agent VM** — No production database credentials for routine agent work; schema via committed migrations + CI/Vercel deploy paths.

## Primary risks

| Threat | Mitigation |
|--------|------------|
| Cross-org data access | Enforce org id on every query; test new routes with RLS |
| Secret leakage in PRs/logs | Never commit `.env`; redact tokens in agent output |
| Over-broad Storage policies | Keep evidence bucket policies minimal; review upload paths |
| SSRF / malicious URLs in imports | Validate user-supplied URLs in transcript/evidence features |
| AI prompt injection via case text | Treat user/AI-generated legal text as untrusted in automation |
| Webhook/cron abuse | Verify `CRON_SECRET`; do not expose maintenance endpoints without auth |

## Agent guardrails

- Do **not** paste production `DATABASE_URL`, service role keys, or user JWTs into PRs or Project docs.
- Prisma + Supabase SQL: commit `prisma/migrations/` and `supabase/migrations/`; production apply via Vercel + **supabase-migrate** workflow.
- New API routes: authenticate, authorize org, validate inputs (Zod).
- Dependencies: run `npm audit` when significantly changing the lockfile.

## Reporting

Contact the repository owner privately for security issues; avoid public issues for unfixed critical vulnerabilities.

## Related

- `docs/supabase-heartbeat.md`
- `.cursor/rules/prisma.mdc`, `.cursor/CLOUD.md`