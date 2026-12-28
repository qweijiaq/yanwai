#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
d="$(mktemp -d "$PWD/build/feedback.XXXXXX")"
stage=feedback
if [[ "${1:-}" == live ]];then stage=feedback-live;fi
echo "$d" >"build/last-$stage"
for part in "$stage" feedback-reopen;do
  POTETO_DATA_DIR="$d" POTETO_AUDIT="$part" "$PWD/build/Audit.app/Contents/MacOS/Yanwai" | tee "$d/$part.log"
done
