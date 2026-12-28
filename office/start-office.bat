@echo off
rem Double-click to open the office. The first run downloads what it needs.
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Get it from https://nodejs.org and try again.
  pause
  exit /b 1
)
if not exist node_modules (
  echo Setting up the office. This happens once and can take a few minutes.
  call npm ci
  if errorlevel 1 (
    echo Setup did not finish. The message above says why.
    pause
    exit /b 1
  )
)
call npm start -- --open
pause
