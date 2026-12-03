#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
src=branding/icon.svg
mkdir -p extension/public/icon
for size in 16 32 48 96 128; do
  rsvg-convert -w "$size" -h "$size" "$src" -o "extension/public/icon/$size.png"
done
rsvg-convert -w 96 -h 96 --page-width 128 --page-height 128 --left 16 --top 16 "$src" -o store/chrome-icon-128.png
rsvg-convert -w 300 -h 300 "$src" -o store/edge-logo-300.png
