#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
d=$(mktemp -d "$PWD/build/cloud.XXXXXX")
echo "$d" > build/last-cloud
if [[ "${1:-}" == live ]]; then
 stages=(cloud cloud-again cloud-study)
elif [[ "${1:-}" == live-once ]]; then
 stages=(single-study restore-study)
else
 stages=(offline-failure)
fi
for stage in "${stages[@]}"; do
  POTETO_DATA_DIR="$d" POTETO_AUDIT="$stage" "$PWD/build/Audit.app/Contents/MacOS/Yanwai" | tee "$d/$stage.log"
done
