#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
FRAMEWORK="$PWD/third_party/llama/build-apple/llama.xcframework/macos-arm64_x86_64"
mkdir -p build/Frameworks build/MacOS
if [ ! -f build/Frameworks/llama.framework/llama ]; then
  cp -R "$FRAMEWORK/llama.framework" build/Frameworks/
  find build/Frameworks/llama.framework -name _CodeSignature -type d -prune -exec rm -r {} +
  lipo "$FRAMEWORK/llama.framework/llama" -thin arm64 -output build/Frameworks/llama.framework/Versions/A/llama
  rm -r build/Frameworks/llama.framework/Versions/A/{Headers,Modules} build/Frameworks/llama.framework/{Headers,Modules}
  codesign -fs - --timestamp=none build/Frameworks/llama.framework
fi
clang++ -O3 -std=c++17 -arch arm64 -mmacosx-version-min=14.0 -F"$FRAMEWORK" -I"$FRAMEWORK/llama.framework/Headers" -framework llama -Wl,-rpath,@executable_path/../Frameworks src/ai/infer.cpp -o build/MacOS/PotetoInfer
