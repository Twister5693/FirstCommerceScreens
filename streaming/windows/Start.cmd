@echo off
setlocal
title First Commerce Screens Relay
cd /d "%~dp0" || exit /b 1
echo Checking local ports. Existing programs will be left running.
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -Command "$p=[Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties(); if (($p.GetActiveTcpListeners() | Where-Object {$_.Port -in 1935,8554,8889,9997}) -or ($p.GetActiveUdpListeners() | Where-Object {$_.Port -eq 8189})) {exit 1};exit 0"
if errorlevel 1 (
 echo Port check failed or a required port is busy. Run Check relay. Do not stop other services.
 pause
 exit /b 1
)
echo Close this window to stop the relay after the local output stops.
echo If prompted about firewall access, cancel and follow the guide.
".\mediamtx.exe" ".\mediamtx.yml"
if errorlevel 1 pause
