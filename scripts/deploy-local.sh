#!/usr/bin/env bash
# Build this fork and publish it on this Mac over the tailnet:
#   ~/.local/share/zmk-studio/www  <- static files
#   launchd agent dev.armand1m.zmk-studio serves them on 127.0.0.1:4174
#   tailscale serve exposes https://<this-machine>.<tailnet>.ts.net:8445 (tailnet only)
set -euo pipefail
cd "$(dirname "$0")/.."

WWW="$HOME/.local/share/zmk-studio/www"
LABEL="dev.armand1m.zmk-studio"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
PORT=4174
HTTPS_PORT=8445

npm run build
mkdir -p "$WWW"
rsync -a --delete --exclude downloads/ dist/ "$WWW/"

if [ ! -f "$PLIST" ]; then
  cat > "$PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>/usr/bin/python3</string>
    <string>-m</string><string>http.server</string>
    <string>$PORT</string>
    <string>--bind</string><string>127.0.0.1</string>
    <string>--directory</string><string>$WWW</string>
  </array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardErrorPath</key><string>$HOME/.local/share/zmk-studio/server.log</string>
</dict>
</plist>
PLIST
  launchctl bootstrap "gui/$(id -u)" "$PLIST"
fi

tailscale serve --bg --https="$HTTPS_PORT" "http://127.0.0.1:$PORT" >/dev/null
echo "Deployed: https://$(tailscale status --json | python3 -c 'import json,sys; print(json.load(sys.stdin)["Self"]["DNSName"].rstrip("."))'):$HTTPS_PORT"
