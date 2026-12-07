@echo off
setlocal EnableExtensions
title Record with Playwright
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Install the LTS version from https://nodejs.org, then run this again.
  pause
  exit /b 1
)

set "PWDIR=%~dp0recorder"
set "PW=%PWDIR%\node_modules\.bin\playwright.cmd"
if exist "%PW%" goto ready
echo.
echo First run: installing the Playwright recorder and its browser.
echo This takes a few minutes and needs an internet connection.
echo.
if not exist "%PWDIR%" mkdir "%PWDIR%"
pushd "%PWDIR%"
if not exist package.json call npm init -y >nul
call npm install --no-audit --no-fund playwright
if errorlevel 1 goto installfail
call "%PW%" install chromium
if errorlevel 1 goto installfail
popd
goto ready

:installfail
popd
echo.
echo Installing Playwright failed. Check your internet connection or company proxy,
echo or ask IT to allow npm (registry.npmjs.org) and the Playwright browser download.
pause
exit /b 1

:ready
if not exist "%~dp0recordings" mkdir "%~dp0recordings"
echo.
set "URL="
set /p "URL=Application URL to record (for example https://your-env.operations.dynamics.com): "
if not defined URL (
  echo No URL entered.
  pause
  exit /b 1
)
set "NAME="
set /p "NAME=Name for this recording (for example create-sales-order): "
if not defined NAME set "NAME=recording-%RANDOM%"
set "OUT=%~dp0recordings\%NAME%.spec.ts"
set "AUTH=%~dp0recordings\.signin-state.json"
set LOAD=
if exist "%AUTH%" set LOAD=--load-storage="%AUTH%"

echo.
echo A browser opens with the Playwright Inspector next to it.
echo   1. Sign in if asked (your sign-in is remembered for next time).
echo   2. Do your test. Use the Inspector toolbar to add checks (assertions).
echo   3. Close the browser window to save the recording.
echo.
call "%PW%" codegen %LOAD% --save-storage="%AUTH%" --target=playwright-test --output="%OUT%" "%URL%"

if exist "%OUT%" (
  echo.
  echo Saved: %OUT%
  echo Next: in Author, click the play icon "Import Playwright recording" and choose this file.
  explorer /select,"%OUT%"
) else (
  echo.
  echo No recording was saved.
)
pause
