@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js is required. Please install Node.js 24.
  pause
  exit /b 1
)
node tools\serve.mjs 4175 --open
if errorlevel 1 pause
