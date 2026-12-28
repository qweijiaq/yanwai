#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
log_dir=$(mktemp -d "$PWD/build/qa.XXXXXX")
printf "%s\n" "$log_dir" > build/last-audit
for stage in first second third; do
  echo "===== $stage ====="
  POTETO_DATA_DIR="$log_dir" POTETO_AUDIT="$stage" "$PWD/build/Audit.app/Contents/MacOS/Yanwai" | tee "$log_dir/$stage.log"
done
