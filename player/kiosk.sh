#!/bin/bash
url=http://127.0.0.1:3300
while :; do
 until curl -fs "$url/" >/dev/null;do sleep 1;done
 cage -- chromium --ozone-platform=wayland --kiosk --incognito --no-first-run \
 --no-default-browser-check --noerrdialogs --disable-session-crashed-bubble \
 --autoplay-policy=no-user-gesture-required --user-data-dir="$HOME/.commerce-browser" "$url/" &
 pid=$!
 sleep 35
 while kill -0 "$pid" 2>/dev/null;do
  if ! curl --max-time 4 -fs "$url/health" >/dev/null;then
   kill "$pid"
   break
  fi
  sleep 10
 done
 wait "$pid"
 sleep 2
done
