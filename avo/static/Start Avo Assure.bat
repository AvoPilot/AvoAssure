@echo off
cd /d "%~dp0"
rem Start the live recorder in its own window when Node.js and Playwright are installed.
where node >nul 2>nul && if exist "%~dp0recorder\node_modules\playwright" start "Avo Assure live recorder" /min cmd /c node "%~dp0recorder-bridge.js"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1" %*
pause
