# Design — Lawstack

## Design intent

Lawstack should feel **trustworthy and workmanlike** for litigators — dense information, clear workflow steps, minimal decoration. Favor readability of legal content over marketing chrome.

## Canonical protocol for agents

When building or redesigning UI, follow the **Discover → Define → Deliver** protocol in repo `.cursorrules` when present: short `<design_plan>` before substantial UI code.

## System constraints

| Area | Convention |
|------|------------|
| **Stack** | Next.js App Router, React 19, Tailwind 4, shadcn/base-ui |
| **Components** | Reuse patterns under `src/components` (cases, dashboard, settings) |
| **Workflow UI** | Case nav and setup flows are the spine — keep step order obvious |
| **Motion** | Restrained; avoid generic gradient “AI slop” |

## Product surfaces (high level)

- **Landing** — audiences and filing intro for prospects
- **Dashboard** — cases directory, getting started
- **Case workspace** — facts, evidence, analysis, draft, review tabs
- **Settings** — AI providers, integrations, templates

## Accessibility and content

- Real copy only; surface disclaimers that output is not legal advice where appropriate
- Upload and transcript flows need clear progress and error recovery
- Mobile: case steps should remain usable on smaller viewports

## When unsure

Read neighboring case components before inventing new layouts; match spacing in `src/app/dashboard` and `src/components/cases`.