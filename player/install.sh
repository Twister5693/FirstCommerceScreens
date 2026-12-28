#!/bin/bash
# Dedicated Raspberry Pi OS Lite 64-bit (Trixie). Run as the regular kiosk user.
set -euo pipefail
cd "$(dirname "$0")"
[[ $EUID != 0 ]] || { echo 'Run as your Pi login, without sudo'; exit 1; }
read -rp 'Portal origin (https://...): ' portal
read -rsp 'Screen token: ' token
echo
[[ $portal =~ ^https://[a-zA-Z0-9.-]+/?$ && $token =~ ^[a-f0-9-]{36}$ ]] || exit 1
sudo apt-get update
sudo apt-get install -y cage chromium nodejs npm curl pipewire-audio wireplumber
node -e 'if(parseInt(process.versions.node)<20) process.exit(1)'
npm ci --omit=dev
sudo install -m600 /dev/null /etc/commerce.env
printf 'PORTAL=%s\nTOKEN=%s\n' "${portal%/}" "$token" | sudo tee /etc/commerce.env >/dev/null
sudo tee /etc/systemd/system/commerce.service >/dev/null <<UNIT
[Unit]
Description=Commerce display cache
After=local-fs.target
[Service]
User=$USER
WorkingDirectory=$PWD
EnvironmentFile=/etc/commerce.env
ExecStart=/usr/bin/node server.js
Restart=always
RestartSec=2
[Install]
WantedBy=multi-user.target
UNIT
sudo mkdir -p /etc/chromium/policies/managed
sudo tee /etc/chromium/policies/managed/commerce.json >/dev/null <<'JSON'
{"LocalNetworkAccessAllowedForUrls":["http://127.0.0.1:3300"],"AutoplayAllowed":true,"DeveloperToolsAvailability":2,"BrowserSignin":0,"PasswordManagerEnabled":false}
JSON
sudo systemctl daemon-reload
sudo systemctl enable commerce
sudo systemctl restart commerce
systemctl --user enable --now pipewire.socket pipewire-pulse.socket wireplumber.service
sudo raspi-config nonint do_boot_behaviour B2
sudo raspi-config nonint do_blanking 1
if ! grep -qs 'commerce kiosk' ~/.bash_profile; then
 printf '\n# commerce kiosk\nif [ "$(tty)" = /dev/tty1 ]; then exec bash %q; fi\n' "$PWD/kiosk.sh" >> ~/.bash_profile
fi
echo 'Reboot to launch. Use SSH for maintenance.'
