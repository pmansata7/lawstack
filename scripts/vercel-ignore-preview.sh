#!/usr/bin/env bash
# Vercel Ignored Build Step: exit 0 = skip, exit 1 = build.
set -euo pipefail
if [ "${VERCEL_ENV:-}" = "production" ]; then
  exit 1
fi
exit 0