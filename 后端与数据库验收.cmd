@echo off
cd /d "%~dp0"
chcp 65001 >nul
node tests/persistence.mjs
if errorlevel 1 goto failed
if exist "data\demo.sqlite" node database/inspect.mjs
if errorlevel 1 goto failed
echo PASS
pause
exit /b 0
:failed
echo FAILED
pause
exit /b 1
