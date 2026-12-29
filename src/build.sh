#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
mode=${1:-app}
case "$mode" in
  app) name="言外.app"; flags=(-O -whole-module-optimization) ;;
  service-audit) name="ServiceAudit.app"; flags=(-D AUDIT -Onone src/tests/Audit.swift src/tests/Features.swift src/tests/Service.swift src/tests/Studio.swift src/tests/Intelligence.swift) ;;
  audit) exec bash src/tests/build-legacy.sh audit ;;
  *) echo "Usage: src/build.sh [app|service-audit|audit]" >&2; exit 2 ;;
esac
mkdir -p build
tmp=$(mktemp -d "$PWD/build/assemble.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
out="$tmp/$name"
c="$out/Contents"
mkdir -p "$c/MacOS" "$c/Resources/Web" "$c/Resources/Notices"
if [[ ! -f build/Yanwai.icns || src/Icon.swift -nt build/Yanwai.icns ]]; then
  swift src/Icon.swift
  iconutil -c icns build/Yanwai.iconset -o build/Yanwai.icns
fi
cp src/Info.plist "$c/Info.plist"
if [[ "$mode" == service-audit ]]; then
  plutil -replace CFBundleIdentifier -string local.poteto.audit "$c/Info.plist"
fi
cp build/Yanwai.icns "$c/Resources/"
cp LICENSE src/NOTICE.txt src/THINREAD-LICENSE.txt "$c/Resources/Notices/"
cp src/web/*.js src/web/style.css src/web/index.html "$c/Resources/Web/"
swiftc -swift-version 5 -target arm64-apple-macos14 "${flags[@]}" src/mac/*.swift -o "$c/MacOS/Yanwai"
codesign -fs - --timestamp=none "$out"
codesign --verify --strict --deep "$out"
if [[ -e "build/$name" ]]; then mv "build/$name" "$tmp/prior.app"; fi
mv "$out" "build/$name"
du -sh "build/$name"
