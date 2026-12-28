@echo off
setlocal
cd /d "%~dp0" || exit /b 1
node -e "process.exit(Number(process.versions.node.split('.')[0])>=22?0:1)"
if errorlevel 1 (
 echo Install Node.js 24 LTS from https://nodejs.org/ then reopen this file.
 pause
 exit /b 1
)
call npm ci --no-audit --no-fund
if errorlevel 1 goto failed
node deploy.mjs
if errorlevel 1 goto failed
pause
exit /b 0
:failed
echo Deployment incomplete. Keep this folder to resume and review the error above.
pause
exit /b 1
