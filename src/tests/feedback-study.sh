#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
d="$(mktemp -d "$PWD/build/feedback-study.XXXXXX")"
echo "$d" >build/last-feedback-study
for part in feedback-study study-reopen; do
  POTETO_DATA_DIR="$d" POTETO_AUDIT="$part" "$PWD/build/Audit.app/Contents/MacOS/Yanwai" | tee "$d/$part.log"
done
