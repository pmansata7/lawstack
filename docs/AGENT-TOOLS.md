# Agent tools (Cloud Agents)

Lawstack Cloud Agents run in Cursor with MCP-backed tools and repo-local skills.

## MCP namespaces (typical Cloud Agent session)

| Namespace | Use on Lawstack |
|-----------|-----------------|
| **cursor-github** | PRs, issues, CI status, code search in `pmansata7/lawstack` |
| **Supabase** | Docs and project introspection when the user connects a project (production DDL still ships via CI/Vercel — agents do not apply prod schema from the VM) |
| **Linear** | Issues and comments when the user links Linear for task tracking |

Other MCPs appear when enabled on the user’s Cursor account; use only when the task requires them.

## Repo skills and rules

| Path | Purpose |
|------|---------|
| `.cursor/skills/verify/SKILL.md` | Required verification before “done” |
| `.cursor/rules/prisma.mdc` | Prisma + Supabase migration workflow |
| `.cursor/CLOUD.md` | Ship workflow, Projects/workers, review bots |
| `docs/PRODUCT.md` | Product brief |
| `docs/DESIGN.md` | UI constraints |
| `docs/SECURITY.md` | Threat model and agent guardrails |

## GitHub Actions (merge)

- `GITHUB_TOKEN` — CI, maintenance routine, heartbeat workflows
- `CURSOR_API_KEY` — PR risk review only
- `SUPABASE_*` — Supabase migrate workflow (see `docs/SHIP-SETUP.md`)