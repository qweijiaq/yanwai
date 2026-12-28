#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
d="$(mktemp -d "$PWD/build/review.XXXXXX")"
echo "$d" >build/last-review
for part in review review-reopen review-restored;do
  POTETO_DATA_DIR="$d" POTETO_AUDIT="$part" "$PWD/build/Audit.app/Contents/MacOS/Yanwai" | tee "$d/$part.log"
done
