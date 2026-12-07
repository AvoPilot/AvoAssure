@echo off
setlocal EnableExtensions
title Avo Assure live recorder
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Install the LTS version from https://nodejs.org, then run this again.
  pause
  exit /b 1
)

set "PWDIR=%~dp0recorder"
set "PW=%PWDIR%\node_modules\.bin\playwright.cmd"
if exist "%PWDIR%\node_modules\playwright" goto run
echo.
echo First run: installing Playwright and its browser for live recording.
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
goto run

:installfail
popd
echo.
echo Installing Playwright failed. Check your internet connection or company proxy,
echo or ask IT to allow npm (registry.npmjs.org) and the Playwright browser download.
pause
exit /b 1

:run
if exist "%PWDIR%\.extras-v2" goto start
echo.
echo Adding Firefox and Safari (WebKit) browsers and email support for executions...
pushd "%PWDIR%"
call npm install --no-audit --no-fund nodemailer >nul
call "%PW%" install firefox webkit
popd
echo done> "%PWDIR%\.extras-v2"
:start
echo.
node "%~dp0recorder-bridge.js"
pause
