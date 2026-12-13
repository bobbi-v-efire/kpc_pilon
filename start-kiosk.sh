#!/usr/bin/env bash
# Киоск-режим для пилона: полный экран, курсор скрыт, экран не гаснет.
# Запускать из папки countdown:  bash start-kiosk.sh [1|2]
set -u

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VARIANT="${1:-1}"
PAGE="index.html"
[ "$VARIANT" = "2" ] && PAGE="variant-2.html"

# не гасим экран и не включаем заставку
command -v xset >/dev/null 2>&1 && {
  xset s off
  xset s noblank
  xset -dpms
}

# прячем курсор, если есть unclutter
command -v unclutter >/dev/null 2>&1 && unclutter -idle 0 -root &

BROWSER=""
for b in chromium chromium-browser google-chrome google-chrome-stable; do
  if command -v "$b" >/dev/null 2>&1; then BROWSER="$b"; break; fi
done

if [ -z "$BROWSER" ]; then
  echo "Не найден Chromium/Chrome. Установите: sudo apt install chromium"
  exit 1
fi

exec "$BROWSER" \
  --kiosk \
  --app="file://$DIR/$PAGE" \
  --autoplay-policy=no-user-gesture-required \
  --no-first-run \
  --no-default-browser-check \
  --disable-infobars \
  --disable-session-crashed-bubble \
  --disable-features=Translate,TranslateUI \
  --disable-pinch \
  --overscroll-history-navigation=0 \
  --disable-background-timer-throttling \
  --disable-renderer-backgrounding \
  --window-position=0,0 \
  --user-data-dir="$DIR/.chrome-kiosk"
