@echo off
rem Double-click to set up the office, or to update it after pulling new changes.
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Get it from https://nodejs.org and try again.
  pause
  exit /b 1
)
node "%~dp0setup.mjs"
if errorlevel 1 pause
