@echo off
cd /d "%~dp0"
chcp 65001 >nul
if not exist "node_modules\mysql2\package.json" (
  call npm ci --ignore-scripts --no-audit --no-fund
  if errorlevel 1 goto end
)
node server/main.mjs --mysql --demo
:end
pause
