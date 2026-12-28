# Design — Lawstack

## Design intent

Lawstack should feel **trustworthy and workmanlike** for litigators — dense information, clear workflow steps, minimal decoration. Favor readability of legal content over marketing chrome.

## Canonical protocol for agents

When building or redesigning UI, follow the **Discover → Define → Deliver** protocol in repo `.cursorrules` when present: short `<design_plan>` before substantial UI code.

## Brand

Source of truth: the Canva brand kit [Lawstack_Final](https://canva.link/ajoasr495zar4q8).

| Color | Hex | Token |
|-------|-----|-------|
| Navy | `#132B56` | `navy-950` |
| Blue | `#1D5FCC` | `brand-600` |
| Light blue | `#6FA3F5` | `brand-400` |
| Paper | `#FAF9F6` | `paper` |
| Stone | `#F1EFE9` | `surface` |

- **Logo:** use `Logo` from `src/components/brand/logo.tsx`. Pass `ground="dark"` on navy (white mark, light-blue left pan); the default is for paper, stone, and white (navy mark, blue left pan).
- **Clear space:** keep at least one beam-height (8/92 of the mark's height) around the mark.
- **Minimum size:** 24px for the mark alone, 16px for the icon tile.
- **Type:** Inter Semibold for the wordmark and headlines, Inter Regular for body text.
- **Assets:** mark geometry lives in `src/lib/brand/mark.ts`. After changing it, run `npm run brand:assets` to regenerate the favicon, app icons, and `public/brand/`. `src/app/opengraph-image.png` is page 9 of the kit, exported from Canva.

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