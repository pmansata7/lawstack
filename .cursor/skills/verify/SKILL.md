---
name: verify
description: Run before marking Lawstack Cloud Agent work done.
---

# Verify (Lawstack)

```bash
npm run lint
npm test
npm run eval
npm run build
```

Prisma/Supabase: follow `.cursor/rules/prisma.mdc`. Do not apply production schema from the agent VM.

Cron (local dev): `GET /api/cron/supabase-heartbeat` with `Authorization: Bearer $CRON_SECRET` if configured.
