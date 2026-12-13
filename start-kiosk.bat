@echo off
rem Киоск-режим для пилона на Windows.
rem Запуск: start-kiosk.bat  (или start-kiosk.bat 2 для второго варианта)
setlocal

set "DIR=%~dp0"
set "PAGE=%DIR%index.html"
if /i "%~1"=="2" set "PAGE=%DIR%variant-2.html"

set "BROWSER="
for %%P in (
  "%ProgramFiles%\Google\Chrome\Application\chrome.exe"
  "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
  "%LocalAppData%\Google\Chrome\Application\chrome.exe"
  "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
  "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
) do (
  if not defined BROWSER if exist %%P set "BROWSER=%%~P"
)

if not defined BROWSER (
  echo Не найден Chrome или Edge.
  pause
  exit /b 1
)

start "" "%BROWSER%" ^
  --kiosk ^
  --autoplay-policy=no-user-gesture-required ^
  --no-first-run ^
  --no-default-browser-check ^
  --disable-infobars ^
  --disable-session-crashed-bubble ^
  --disable-features=Translate,TranslateUI ^
  --disable-pinch ^
  --overscroll-history-navigation=0 ^
  --disable-background-timer-throttling ^
  --disable-renderer-backgrounding ^
  --user-data-dir="%DIR%.chrome-kiosk" ^
  "%PAGE%"
