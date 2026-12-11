#!/usr/bin/env bash
# Build the macOS desktop app (supports Bluetooth) and publish it for
# download next to the self-hosted web app:
#   https://<this-machine>.<tailnet>.ts.net:8445/downloads/ZMK-Studio-Fork-macOS.zip
set -euo pipefail
cd "$(dirname "$0")/.."

npx tauri build --bundles app
APP="src-tauri/target/release/bundle/macos/ZMK Studio Fork.app"
OUT="$HOME/.local/share/zmk-studio/www/downloads"
mkdir -p "$OUT"
rm -f "$OUT/ZMK-Studio-Fork-macOS.zip"
ditto -c -k --keepParent "$APP" "$OUT/ZMK-Studio-Fork-macOS.zip"
echo "Published: $OUT/ZMK-Studio-Fork-macOS.zip"
