# Lawstack explainer videos

Produced from live [lawstack.fyi](https://lawstack.fyi) screenshots and Runway narration (Gemini Flash Lite TTS), assembled with `ffmpeg` (slow Ken Burns pans, 1920×1080).

## Published files

| File | Length | Use |
|------|--------|-----|
| `/marketing/explainer-videos/lawstack-explainer-overview.mp4` | ~54s | Homepage / YouTube product overview |
| `/marketing/explainer-videos/lawstack-explainer-workflow.mp4` | ~42s | “Five stops” workflow section |
| `/marketing/explainer-videos/lawstack-explainer-hook-20s.mp4` | ~17s | LinkedIn, Meta, vertical crops |

Scripts: [`scripts.md`](./scripts.md)

## Rebuild

```bash
# Narration WAVs live in audio/ (or replace with new takes).
docs/marketing/explainer-videos/build-videos.sh
```

Intermediate encodes are written under `.tmp-*` (gitignored).

## Embed on the site

```tsx
<video
  className="w-full rounded-2xl"
  controls
  playsInline
  preload="metadata"
  poster="/marketing/explainer-videos/poster-overview.jpg"
>
  <source src="/marketing/explainer-videos/lawstack-explainer-overview.mp4" type="video/mp4" />
</video>
```

## Credits note

Full AI motion video on Runway starts around **15+ credits** per short clip; these explainers use **~3 Runway credits** for voiceover plus local assembly so they stay usable on a small credit balance. Re-run with Runway `generate_video` + product UI screen capture when you want cinematic B-roll.