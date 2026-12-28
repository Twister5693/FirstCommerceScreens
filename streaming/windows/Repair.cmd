@echo off
setlocal
title First Commerce Screens - Repair automatic conversion
cd /d "%LOCALAPPDATA%\First Commerce Screens Relay" || goto failed
if not exist ffmpeg.exe goto failed
if not exist mediamtx.yml goto failed
echo Stop the relay and both test commands first. OBS settings will not change.
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -Command "$ErrorActionPreference='Stop'; if(Get-Process -Name mediamtx -ErrorAction SilentlyContinue){throw 'Close the relay before repairing.'}; $p=(Resolve-Path -LiteralPath 'mediamtx.yml').Path; $s=[IO.File]::ReadAllText($p); $old='runOnAvailable: .\ffmpeg.exe '; $new='runOnAvailable: ./ffmpeg.exe '; if($s.Contains($new)){Write-Host 'Already repaired.';exit 0}; if(!$s.Contains($old)){throw 'Unexpected relay configuration. No change made.'}; $backup=$p+'.before-repair-'+[guid]::NewGuid().ToString(); $tmp=$backup+'.tmp'; [IO.File]::WriteAllText($tmp,$s.Replace($old,$new)); [IO.File]::Replace($tmp,$p,$backup); Write-Host 'Backup saved to' $backup"
if errorlevel 1 goto failed
echo Ready. Start the relay and repeat only the test pattern command.
pause
exit /b 0
:failed
echo Repair could not finish. Check the relay folder and any error above.
pause
exit /b 1
