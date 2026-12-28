#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
APP="${1:-"$PWD/../言外.app"}"
WEIGHT=third_party/q4/potato.gguf
if [ ! -s "$WEIGHT" ]; then
 if [ ! -s "$APP/Contents/Resources/Poteto.gguf" ];then
   echo '请把已交付的言外.app 放在源码文件夹旁边，或传入 App 的绝对路径。'
   exit 1
 fi
 mkdir -p third_party/q4
 cp -c "$APP/Contents/Resources/Poteto.gguf" "$WEIGHT" || cp "$APP/Contents/Resources/Poteto.gguf" "$WEIGHT"
fi
echo "00fe7986ff5f6b463e62455821146049db6f9313603938a70800d1fb69ef11a4  $WEIGHT" | /usr/bin/shasum -a 256 -c -
POTETO_OUTPUT="$PWD/build/言外.app" src/build.sh app
