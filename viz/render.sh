#!/usr/bin/env bash
# Render every infographic source to PDF, so no binary artifacts are committed.
# Sources live in viz/infographics/src; the gallery links the PDFs produced here.
#
#   viz/render.sh [out-dir]           default: viz/infographics
#   CHROME_BIN=/path/to/chrome viz/render.sh
#
# Chrome is preinstalled on GitHub's ubuntu runners; locally, point CHROME_BIN
# at any Chrome/Chromium. Each source sets @page A4, so the output is A4.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${1:-$ROOT/viz/infographics}"
SRC="$ROOT/viz/infographics/src"
CHROME="${CHROME_BIN:-google-chrome}"

mkdir -p "$OUT"
shopt -s nullglob
files=("$SRC"/*.html)
if [ ${#files[@]} -eq 0 ]; then
  echo "no sources in $SRC" >&2
  exit 1
fi

for f in "${files[@]}"; do
  name="$(basename "$f" .html)"
  "$CHROME" \
    --headless=new \
    --disable-gpu \
    --no-sandbox \
    --hide-scrollbars \
    --no-pdf-header-footer \
    --virtual-time-budget=6000 \
    --print-to-pdf="$OUT/$name.pdf" \
    "file://$f" >/dev/null 2>&1
  echo "rendered $name.pdf"
done
