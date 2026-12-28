@echo off
setlocal
title First Commerce Screens - Local checks
cd /d "%~dp0" || exit /b 1
echo Candidate feed addresses - use the adapter connected to the Pi network.
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -Command "Get-NetIPConfiguration | Where-Object {$_.NetAdapter.Status -eq 'Up'} | ForEach-Object { $alias=$_.InterfaceAlias; $_.IPv4Address | ForEach-Object {Write-Host $alias ('http://'+$_.IPAddress+':8889/service/whep')} }"
echo.
echo Expected TCP ports 1935, 8554, 8889 and UDP 8189 when running.
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -Command "Get-NetTCPConnection -State Listen | Where-Object {$_.LocalPort -in 1935,8554,8889,9997} | Format-Table LocalAddress,LocalPort,OwningProcess; Get-NetUDPEndpoint | Where-Object {$_.LocalPort -eq 8189} | Format-Table LocalAddress,LocalPort,OwningProcess"
echo Local relay status - a missing feed is normal before the second output starts.
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -Command "try { $r=Invoke-RestMethod -TimeoutSec 3 -Uri 'http://127.0.0.1:9997/v3/paths/list'; foreach($p in $r.items){Write-Host $p.name 'ready:' $p.ready 'tracks:' ($p.tracks -join ',')} } catch {Write-Host 'Relay API unavailable. Check Start relay.'}"
echo Confirm playback on a Pi to test the network and firewall.
pause
