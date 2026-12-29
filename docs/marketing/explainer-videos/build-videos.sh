#!/usr/bin/env bash
# Assemble Lawstack explainers from site screenshots + narration WAVs.
# Requires: ffmpeg, ffprobe. Run from repo root:
#   docs/marketing/explainer-videos/build-videos.sh

set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
OUT="$ROOT/../../../public/marketing/explainer-videos"
mkdir -p "$OUT"

FPS=30
W=1920
H=1080
# Browsers decode HD video as BT.709, so encode and tag it that way or the brand
# colors shift.
BT709=(-colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv)

# Zooms from the top edge so the site header and logo stay in frame, and works at
# twice the output size because zoompan rounds to whole pixels and visibly jitters.
slide_video() {
  local img="$1"
  local seconds="$2"
  local out="$3"
  local frames
  frames=$(python3 -c "import math; print(max(1, math.ceil(float('${seconds}') * ${FPS})))")
  ffmpeg -y -hide_banner -loglevel error \
    -loop 1 -i "$img" \
    -vf "scale=$((W * 2)):$((H * 2)):force_original_aspect_ratio=increase,crop=$((W * 2)):$((H * 2)),zoompan=z='min(zoom+0.00035,1.06)':x='iw/2-(iw/zoom/2)':y=0:d=${frames}:s=${W}x${H}:fps=${FPS},scale=out_color_matrix=bt709:out_range=tv,format=yuv420p" \
    -t "$seconds" \
    -c:v libx264 -pix_fmt yuv420p "${BT709[@]}" "$out"
}

concat_slides() {
  local list="$1"
  local out="$2"
  ffmpeg -y -hide_banner -loglevel error \
    -f concat -safe 0 -i "$list" \
    -c:v libx264 -pix_fmt yuv420p "${BT709[@]}" "$out"
}

mux_audio() {
  local video="$1"
  local audio="$2"
  local out="$3"
  ffmpeg -y -hide_banner -loglevel error \
    -i "$video" -i "$audio" \
    -c:v copy -c:a aac -b:a 192k -shortest \
    -movflags +faststart "$out"
}

dur_audio() {
  ffprobe -v error -show_entries format=duration -of csv=p=0 "$1"
}

build_overview() {
  local audio="$ROOT/audio/overview.wav"
  [[ -f "$audio" ]] || { echo "Missing $audio"; return 1; }
  local total
  total=$(dur_audio "$audio")
  local d1 d2 d3
  d1=$(python3 -c "print(round($total*0.38, 3))")
  d2=$(python3 -c "print(round($total*0.34, 3))")
  d3=$(python3 -c "print(round($total-$d1-$d2, 3))")
  local tmp="$ROOT/.tmp-overview"
  mkdir -p "$tmp"
  slide_video "$ROOT/lawstack-hero.png" "$d1" "$tmp/s1.mp4"
  slide_video "$ROOT/lawstack-features.png" "$d2" "$tmp/s2.mp4"
  slide_video "$ROOT/lawstack-workflow.png" "$d3" "$tmp/s3.mp4"
  printf "file '%s'\nfile '%s'\nfile '%s'\n" "$tmp/s1.mp4" "$tmp/s2.mp4" "$tmp/s3.mp4" >"$tmp/list.txt"
  concat_slides "$tmp/list.txt" "$tmp/slides.mp4"
  mux_audio "$tmp/slides.mp4" "$audio" "$OUT/lawstack-explainer-overview.mp4"
}

build_workflow() {
  local audio="$ROOT/audio/workflow.wav"
  [[ -f "$audio" ]] || { echo "Missing $audio"; return 1; }
  local total
  total=$(dur_audio "$audio")
  local d1 d2
  d1=$(python3 -c "print(round($total*0.55, 3))")
  d2=$(python3 -c "print(round($total-$d1, 3))")
  local tmp="$ROOT/.tmp-workflow"
  mkdir -p "$tmp"
  slide_video "$ROOT/lawstack-workflow.png" "$d1" "$tmp/s1.mp4"
  slide_video "$ROOT/lawstack-stats.png" "$d2" "$tmp/s2.mp4"
  printf "file '%s'\nfile '%s'\n" "$tmp/s1.mp4" "$tmp/s2.mp4" >"$tmp/list.txt"
  concat_slides "$tmp/list.txt" "$tmp/slides.mp4"
  mux_audio "$tmp/slides.mp4" "$audio" "$OUT/lawstack-explainer-workflow.mp4"
}

build_intake() {
  local audio="$ROOT/audio/intake.wav"
  [[ -f "$audio" ]] || { echo "Missing $audio (Runway TTS — see scripts.md §4)"; return 1; }
  for n in 01 02 03 04; do
    [[ -f "$ROOT/lawstack-intake-step-${n}.png" ]] || {
      echo "Missing $ROOT/lawstack-intake-step-${n}.png — run: node docs/marketing/explainer-videos/render-intake-slides.mjs"
      return 1
    }
  done
  local total
  total=$(dur_audio "$audio")
  local d1 d2 d3 d4
  read -r d1 d2 d3 d4 < <(
    python3 -c "
import math
total = float('${total}')
# Weights follow narration length per step (see scripts.md §4).
weights = [0.22, 0.24, 0.26, 0.28]
durs = [round(total * w, 3) for w in weights]
durs[-1] = round(total - sum(durs[:-1]), 3)
print(' '.join(str(d) for d in durs))
"
  )
  local tmp="$ROOT/.tmp-intake"
  mkdir -p "$tmp"
  slide_video "$ROOT/lawstack-intake-step-01.png" "$d1" "$tmp/s1.mp4"
  slide_video "$ROOT/lawstack-intake-step-02.png" "$d2" "$tmp/s2.mp4"
  slide_video "$ROOT/lawstack-intake-step-03.png" "$d3" "$tmp/s3.mp4"
  slide_video "$ROOT/lawstack-intake-step-04.png" "$d4" "$tmp/s4.mp4"
  printf "file '%s'\nfile '%s'\nfile '%s'\nfile '%s'\n" \
    "$tmp/s1.mp4" "$tmp/s2.mp4" "$tmp/s3.mp4" "$tmp/s4.mp4" >"$tmp/list.txt"
  concat_slides "$tmp/list.txt" "$tmp/slides.mp4"
  mux_audio "$tmp/slides.mp4" "$audio" "$OUT/lawstack-explainer-intake.mp4"
  ffmpeg -y -hide_banner -loglevel error \
    -i "$ROOT/lawstack-intake-step-01.png" -vf "scale=${W}:${H}" -frames:v 1 -q:v 3 \
    "$OUT/poster-intake.jpg"
}

build_hook() {
  local audio="$ROOT/audio/hook.wav"
  [[ -f "$audio" ]] || { echo "Missing $audio"; return 1; }
  local total
  total=$(dur_audio "$audio")
  local tmp="$ROOT/.tmp-hook"
  mkdir -p "$tmp"
  slide_video "$ROOT/lawstack-hero.png" "$total" "$tmp/slides.mp4"
  mux_audio "$tmp/slides.mp4" "$audio" "$OUT/lawstack-explainer-hook.mp4"
}

build_poster() {
  ffmpeg -y -hide_banner -loglevel error \
    -i "$ROOT/lawstack-hero.png" -vf "scale=${W}:${H}" -frames:v 1 -q:v 3 \
    "$OUT/poster-overview.jpg"
}

build_overview
build_workflow
build_intake
build_hook
build_poster
echo "Wrote:"
ls -la "$OUT"/*.mp4 "$OUT"/poster-*.jpg
