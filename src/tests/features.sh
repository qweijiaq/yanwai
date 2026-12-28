#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
d=$(mktemp -d "$PWD/build/features.XXXXXX")
printf "%s\n" "$d" > build/last-features
for stage in features features-reopen features-clean;do
 POTETO_DATA_DIR="$d" POTETO_AUDIT="$stage" "$PWD/build/Audit.app/Contents/MacOS/Yanwai" | tee "$d/$stage.log"
done
mkdir -p "$d/conflict"
POTETO_DATA_DIR="$d/conflict" POTETO_AUDIT=conflicts "$PWD/build/Audit.app/Contents/MacOS/Yanwai" | tee "$d/conflict/test.log"
