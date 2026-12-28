#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
[[ "${1:-}" == live ]] || { echo '需要明确选择 live 在线测试'; exit 2; }
sourceDir="$(cat build/last-feedback-study)"
[[ "$sourceDir" == "$PWD"/build/feedback-study.* && ! -L "$sourceDir" && ! -L "$sourceDir/prompts.sqlite3" ]] || exit 1
grep -q '^STUDY_FEEDBACK_REOPEN_OK' "$sourceDir/study-reopen.log"
d="$(mktemp -d "$PWD/build/transfer.XXXXXX")"
cp "$sourceDir/prompts.sqlite3" "$d/"
echo "$d" >build/last-transfer
for part in feedback-transfer transfer-reopen;do
  POTETO_DATA_DIR="$d" POTETO_AUDIT="$part" "$PWD/build/Audit.app/Contents/MacOS/Yanwai" | tee "$d/$part.log"
done
