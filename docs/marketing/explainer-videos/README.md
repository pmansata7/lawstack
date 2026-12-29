# Lawstack explainer videos

Produced from live [lawstack.fyi](https://lawstack.fyi) screenshots and Runway narration (Gemini Flash Lite TTS), assembled with `ffmpeg` (slow Ken Burns pans, 1920×1080).

## Published files

| File | Length | Use |
|------|--------|-----|
| `/marketing/explainer-videos/lawstack-explainer-overview.mp4` | ~54s | Homepage / YouTube product overview |
| `/marketing/explainer-videos/lawstack-explainer-workflow.mp4` | ~42s | “Five stops” workflow section |
| `/marketing/explainer-videos/lawstack-explainer-hook.mp4` | ~17s | LinkedIn, Meta, vertical crops |
| `/marketing/explainer-videos/lawstack-explainer-intake.mp4` | ~55s | Public client intake — four-step process walkthrough |

Scripts: [`scripts.md`](./scripts.md)

## Rebuild

```bash
# Narration WAVs live in audio/ (or replace with new takes).
# Intake slides (needs root `sharp` from package.json):
#   node docs/marketing/explainer-videos/render-intake-slides.mjs
docs/marketing/explainer-videos/build-videos.sh
```

The script also writes `poster-overview.jpg`. To refresh the visuals, replace the four `lawstack-*.png` screenshots first: capture the live homepage at a 1440×810 viewport (16:9, 3840×2160 output) with the site header in frame and the embedded players hidden.

Intermediate encodes are written under `.tmp-*` (gitignored).

## On the site

Embedded on the homepage (`src/app/page.tsx`):

- **Overview** — `ProductExplainer` section (`#product-video`) directly under the hero.
- **Workflow** — inside `HowItWorks` (`#how-it-works`), under the five step cards.

Static files remain under `public/marketing/explainer-videos/` (not a separate marketing route).

## Credits note

Full AI motion video on Runway starts around **15+ credits** per short clip; these explainers use **~3 Runway credits** for voiceover plus local assembly so they stay usable on a small credit balance. Re-run with Runway `generate_video` + product UI screen capture when you want cinematic B-roll.
