#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
mkdir -p build
folder="$(mktemp -d "$PWD/build/store-check.XXXXXX")"
trap 'rm -rf "$folder"' EXIT
swiftc src/mac/Store.swift src/mac/MethodExport.swift src/tests/FeedbackStore.swift -o "$folder/FeedbackStore"
POTETO_DATA_DIR="$folder/data" "$folder/FeedbackStore"
