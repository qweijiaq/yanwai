#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
d=$(mktemp -d "$PWD/build/bulk.XXXXXX")
echo "$d" >build/last-bulk
for stage in bulk bulk-reopen;do
  POTETO_DATA_DIR="$d" POTETO_AUDIT="$stage" "$PWD/build/Audit.app/Contents/MacOS/Yanwai" | tee "$d/$stage.log"
done
