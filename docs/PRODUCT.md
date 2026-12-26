# Product — Lawstack

**Positioning:** AI for real-world litigation — turn facts into evidence-backed pleadings that survive motions to dismiss.

## One line

Organize case facts and evidence, run AI legal analysis against element templates, and draft court-ready complaints inside an organization-scoped workspace.

## Who it is for

| Persona | Job to be done |
|---------|----------------|
| **Attorney / solo** | Stand up a case, stress-test claims, export a filing-ready complaint |
| **Paralegal** | Intake facts, upload evidence, maintain timeline and witnesses |
| **Firm admin** | Provision org, AI provider settings, roles |
| **Small-claims self-helper** | Guided workflow for limited jurisdiction matters |

## Core capabilities

- **Case setup** — Jurisdiction, claims from legal element templates (incl. small claims)
- **Facts & evidence** — Timeline, documents, witnesses, damages, transcripts (incl. Granola import)
- **AI analysis** — Map facts to elements, dismissal risk, draft review loops
- **Drafting** — Structured complaints with export paths
- **Collaboration** — Org invites, per-matter access assignments, matter tasks, draft @mentions, and roles (Owner, Admin, Attorney, Paralegal, Viewer)

## What we are not

- Not legal advice or a lawyer replacement — outputs require professional review
- Not e-filing — export and file through court systems manually
- Not open public legal data — cases are org-scoped with Supabase RLS

## Success signals (internal)

- Cases progress through workflow steps with complete intake
- Drafts pass internal review and export successfully
- AI provider routing works per org settings (OpenAI, OpenRouter, Anthropic, Bedrock)

## Related docs

- `README.md` — setup and env
- `docs/SHIP-SETUP.md`, `.cursor/rules/prisma.mdc`
- Keep this brief aligned when positioning changes