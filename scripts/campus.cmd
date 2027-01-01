@echo off
setlocal
cd /d "%~dp0.."
chcp 65001 >nul
if defined CAMPUS_JAVA_HOME (
  set "JAVA_HOME=%CAMPUS_JAVA_HOME%"
) else (
  for /d %%D in ("%USERPROFILE%\.jdks\openjdk-25*" "%USERPROFILE%\.jdks\temurin-25*") do if exist "%%~fD\bin\javac.exe" set "JAVA_HOME=%%~fD"
)
if not exist "%JAVA_HOME%\bin\javac.exe" (
  echo Please set CAMPUS_JAVA_HOME to your JDK 17-25 installation.
  exit /b 1
)
set "PATH=%JAVA_HOME%\bin;%PATH%"
set "JAR=backend\target\campus.jar"
if /i "%~1"=="build" goto build
if /i "%~1"=="release" goto release
if /i "%~1"=="test" goto test
if not exist "%JAR%" (
  call :build
  if errorlevel 1 exit /b 1
)
if /i "%~1"=="check"  goto check
if /i "%~1"=="backup" goto backup
if /i "%~1"=="start" goto start
if /i not "%~1"=="demo" exit /b 2
rem A second double-click must not start another scheduler on the same demo database.
powershell.exe -NoProfile -NonInteractive -Command "$p=$env:PORT; foreach($f in '.env.mysql','.env'){if(!$p -and (Test-Path $f)){$p=(Get-Content $f | Where-Object {$_ -match '^PORT=\d+$'} | Select-Object -First 1) -replace '^PORT=',''}}; if(!$p){$p=8787}; try{$url='http://127.0.0.1:'+([int]$p); $cfg=(Invoke-RestMethod ($url+'/api/config') -TimeoutSec 3).data; if($cfg.backend -eq 'spring-boot' -and $cfg.database -eq 'mysql' -and $cfg.demo){Write-Host ('Qinghe demo already running at '+$url+'/admin/'); exit 0}}catch{}; exit 1"
if not errorlevel 1 exit /b 0
echo Qinghe Spring Boot + MySQL   http://127.0.0.1:8787/admin/
"%JAVA_HOME%\bin\java.exe" -Dfile.encoding=UTF-8 -jar "%JAR%" --demo
exit /b %errorlevel%
:start
"%JAVA_HOME%\bin\java.exe" -Dfile.encoding=UTF-8 -jar "%JAR%"
exit /b %errorlevel%
:check
"%JAVA_HOME%\bin\java.exe" -Dfile.encoding=UTF-8 -jar "%JAR%" --demo --check
exit /b %errorlevel%
:backup
"%JAVA_HOME%\bin\java.exe" -Dfile.encoding=UTF-8 -jar "%JAR%" --demo --backup
exit /b %errorlevel%
:test
rem The running web server may hold a Windows file lock on target\campus.jar.
set "CAMPUS_TEST_JAR=backend\target\acceptance\campus.jar"
call mvn.cmd -B -ntp -f backend\pom.xml -Dcampus.output=target/acceptance package
if errorlevel 1 exit /b 1
call :release
if errorlevel 1 exit /b 1
set "CAMPUS_RELEASE_JAR=backend\target\release\campus.jar"
if not exist "node_modules\mysql2\package.json" (
  call npm.cmd ci --include=dev --ignore-scripts --no-audit --no-fund
  if errorlevel 1 exit /b 1
)
node database\design.mjs --check
if errorlevel 1 exit /b 1
node tests\pages.mjs
if errorlevel 1 exit /b 1
node tests\release.mjs
if errorlevel 1 exit /b 1
node tests\mysql.mjs --browser
exit /b %errorlevel%
:release
call mvn.cmd -B -ntp -f backend\pom.xml -Prelease -DskipTests clean package
exit /b %errorlevel%
:build
call mvn.cmd -B -ntp -f backend\pom.xml package
exit /b %errorlevel%
