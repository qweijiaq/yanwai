#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
if [[ "${1:-}" != live ]]; then
  echo '需要显式指定 live 才会发送合成样例到 OpenCode Go。'
  exit 2
fi
d="$(mktemp -d "$PWD/build/combined.XXXXXX")"
for part in combined combined-reopen; do
  POTETO_DATA_DIR="$d" POTETO_AUDIT="$part" "$PWD/build/Audit.app/Contents/MacOS/Yanwai" | tee "$d/$part.log"
done
