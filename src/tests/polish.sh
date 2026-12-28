#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
stage=polish
if [[ "${1:-}" == live ]]; then stage=polish-live; fi
if [[ "${1:-}" == quick ]]; then stage=polish-quick; fi
d=$(mktemp -d "$PWD/build/polish.XXXXXX")
echo "$d" >"build/last-$stage"
POTETO_DATA_DIR="$d" POTETO_AUDIT="$stage" "$PWD/build/Audit.app/Contents/MacOS/Yanwai" | tee "$d/check.log"
