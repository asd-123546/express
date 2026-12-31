@echo off
cd /d "%~dp0"
chcp 65001 >nul
call scripts\campus.cmd demo
set "result=%errorlevel%"
pause
exit /b %result%
