@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Please install Node.js 24, then reopen this launcher.
  pause
  exit /b 1
)
if not exist "dist\index.html" (
  echo Before the first launch, open a terminal in this folder and run:
  echo   npm ci
  echo   npm run build
  echo Then reopen this launcher.
  pause
  exit /b 1
)
node tools\serve.mjs --open
if errorlevel 1 (
  pause
  exit /b 1
)
