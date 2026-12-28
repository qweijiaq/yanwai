#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
MODE=${1:-app}
OUT=${POTETO_OUTPUT:-"$PWD/build/言外.app"}
EXTRA=()
if [[ "$MODE" == audit ]];then
  OUT="$PWD/build/Audit.app"
  EXTRA=(-D AUDIT src/tests/Audit.swift src/tests/Features.swift)
fi
if [[ ! -f build/MacOS/PotetoInfer || src/ai/infer.cpp -nt build/MacOS/PotetoInfer ]]; then src/ai/build.sh;fi
if [[ ! -f build/Yanwai.icns || src/Icon.swift -nt build/Yanwai.icns ]];then swift src/Icon.swift; iconutil -c icns build/Yanwai.iconset -o build/Yanwai.icns;fi
SOURCE="$PWD/third_party/q4/potato.gguf"
if [[ ! -s "$SOURCE" ]];then echo "Missing Qwen3.5-4B Q4_K_M";exit 1;fi
C="$OUT/Contents"
mkdir -p "$C/MacOS" "$C/Resources/Web" "$C/Frameworks" "$C/Resources/Notices"
if [[ -e "$C/_CodeSignature" ]];then rm -f "$C/_CodeSignature/CodeResources";fi
cp src/Info.plist "$C/Info.plist"
if [[ "$MODE" == audit ]];then plutil -replace CFBundleIdentifier -string local.poteto.audit "$C/Info.plist";fi
cp build/Yanwai.icns "$C/Resources/"
cp third_party/{LLAMA,QWEN}-LICENSE.txt "$C/Resources/Notices/"
cp src/NOTICE.txt src/THINREAD-LICENSE.txt "$C/Resources/Notices/"
cp -R build/Frameworks/llama.framework "$C/Frameworks/"
cp build/MacOS/PotetoInfer "$C/MacOS/"
if [[ ! -e "$C/Resources/Poteto.gguf" ]]; then cp -c "$SOURCE" "$C/Resources/Poteto.gguf" || cp "$SOURCE" "$C/Resources/Poteto.gguf";fi
cp src/web/*.js src/web/style.css "$C/Resources/Web/"
cp src/web/index.html "$C/Resources/Web/"
if [[ "$MODE" != web || ! -x "$C/MacOS/Yanwai" ]];then
 if [[ "$MODE" == audit ]];then
   swiftc -swift-version 5 -target arm64-apple-macos14 -Onone src/mac/*.swift "${EXTRA[@]}" -o "$C/MacOS/Yanwai"
 else
   swiftc -swift-version 5 -target arm64-apple-macos14 -O -whole-module-optimization src/mac/*.swift -o "$C/MacOS/Yanwai"
 fi
fi
codesign -fs - --timestamp=none "$C/Frameworks/llama.framework" 2>/dev/null
codesign -fs - --timestamp=none "$C/MacOS/PotetoInfer" 2>/dev/null
codesign -fs - --timestamp=none "$OUT"
codesign --verify --strict --deep --verbose=1 "$OUT"
du -sh "$OUT"
