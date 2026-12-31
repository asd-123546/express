@echo off
cd /d "%~dp0"
chcp 65001 >nul
call scripts\campus.cmd test
if errorlevel 1 goto failed
call scripts\campus.cmd check
if errorlevel 1 goto failed
echo PASS
pause
exit /b 0
:failed
echo FAILED
pause
exit /b 1
