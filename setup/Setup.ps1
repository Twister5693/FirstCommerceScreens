param([switch]$Backup,[switch]$Library)
$ErrorActionPreference='Stop'

function Read-CardPass($source,[long]$size,$destination) {
    $inputStream = & $source
    try {
        $hash=[Security.Cryptography.SHA256]::Create()
        $buffer=New-Object byte[] (4MB)
        $done=0L
        while ($done -lt $size) {
            $count=[int][Math]::Min([long]$buffer.Length,($size-$done))
            if ($inputStream.Read($buffer,0,$count) -ne $count) { throw 'Incomplete card read. Keep the original card.' }
            if ($destination) { $destination.Write($buffer,0,$count) }
            [void]$hash.TransformBlock($buffer,0,$count,$buffer,0)
            $done+=$count
            Write-Progress 'Reading card' -Status "$done of $size bytes" -PercentComplete (100*$done/$size)
        }
        [void]$hash.TransformFinalBlock($buffer,0,0)
        [BitConverter]::ToString($hash.Hash).Replace('-','')
    } finally {
        $inputStream.Dispose()
        if ($hash) { $hash.Dispose() }
        Write-Progress 'Reading card' -Completed
    }
}

function Confirm-Image($path) {
    $expected=(Get-Content -LiteralPath "$path.sha256" -Raw).Trim()
    if ($expected -notmatch '^[a-f0-9]{64}$' -or (Get-FileHash -LiteralPath $path).Hash -ne $expected) {
        throw 'Image verification failed. Do not erase the card.'
    }
}

function Save-Card($source,[long]$size,$path) {
    if ($size -le 0 -or (Test-Path -LiteralPath $path) -or (Test-Path -LiteralPath "$path.sha256")) { throw 'Invalid size or existing backup.' }
    $outStream=[IO.File]::Open("$path.partial",'CreateNew','Write','None')
    try {
        Write-Host '1/3 Copying the entire card'
        $first=Read-CardPass $source $size $outStream
        $outStream.Flush($true)
    } finally { $outStream.Dispose() }
    Write-Host '2/3 Reading the card again'
    if ((Read-CardPass $source $size $null) -ne $first) { throw 'Card changed between reads.' }
    Write-Host '3/3 Checking the saved image'
    if ((Get-FileHash -LiteralPath "$path.partial").Hash -ne $first) { throw 'Backup mismatch.' }
    [IO.File]::Move("$path.partial",$path)
    Set-Content -LiteralPath "$path.sha256" -Value $first -Encoding Ascii
    Write-Host "Verified backup saved to $path" -ForegroundColor Green
}

function Get-Card {
    $cards=@(Get-Disk | Where-Object {
        $_.BusType -in 'USB','SD','MMC' -and !$_.IsBoot -and !$_.IsSystem -and !$_.IsOffline -and $_.Size -gt 0
    })
    if ($cards.Count -ne 1) { throw 'Connect exactly one SD reader with a card. Disconnect other external drives.' }
    $cards[0]
}

function Backup-Player {
    Add-Type @'
using Microsoft.Win32.SafeHandles;
using System.Runtime.InteropServices;
public static class CardReader {
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
    public static extern SafeFileHandle CreateFile(string name, uint access, int share,
        System.IntPtr security, int mode, int flags, System.IntPtr template);
}
'@
    $disk=Get-Card
    $drive=[IO.DriveInfo]::new($env:SystemDrive+'\')
    if ($drive.AvailableFreeSpace -lt ($disk.Size+1GB)) { throw 'Free up space on the Windows system drive first.' }
    $label=Read-Host 'Screen name for backup (letters, numbers and dashes)'
    if ($label -notmatch '^[a-z0-9-]{1,48}$') { throw 'Invalid name.' }
    $folder=Join-Path $env:LOCALAPPDATA 'CommerceBackups'
    [void][IO.Directory]::CreateDirectory($folder)
    if ([IO.Path]::GetPathRoot($folder) -ne $drive.Name) { throw 'Local profile must be on system drive.' }
    $path=Join-Path $folder "$label-$(Get-Date -Format yyyyMMdd-HHmmss).img"
    $disk | Format-List Number,FriendlyName,SerialNumber,Size,BusType
    if ((Read-Host "Confirm this is the SD card. Type BACKUP $($disk.Number)") -cne "BACKUP $($disk.Number)") { return }
    Save-Card {
        $current=Get-Card
        if ($current.Number -ne $disk.Number -or $current.Size -ne $disk.Size -or $current.UniqueId -ne $disk.UniqueId) { throw 'Card changed.' }
        $handle=[CardReader]::CreateFile("\\.\PhysicalDrive$($disk.Number)",2147483648,3,[IntPtr]::Zero,3,0,[IntPtr]::Zero)
        if ($handle.IsInvalid) { throw [ComponentModel.Win32Exception]::new() }
        [IO.FileStream]::new($handle,[IO.FileAccess]::Read,4096,$false)
    } $disk.Size $path
}

function Open-Imager([switch]$Restore) {
    Add-Type -AssemblyName System.Windows.Forms
    $dialog=New-Object Windows.Forms.OpenFileDialog
    $dialog.InitialDirectory=Join-Path $env:LOCALAPPDATA 'CommerceBackups'
    $dialog.Filter='Original Yodeck backup (*.img)|*.img'
    $dialog.Title='Choose the verified backup for this exact card'
    if ($dialog.ShowDialog() -ne 'OK') { return }
    $path=$dialog.FileName
    Write-Host "Checking $path"
    Confirm-Image $path
    Write-Host 'Disconnect other drives. Check card label and capacity in Imager. Writing erases the selected device.'
    if ($Restore) {
        Write-Host "Choose Use custom and select $path"
        Write-Host 'Skip ALL OS customization. Verify after writing and return to the original Pi.'
        $word='RESTORE'
    } else {
        Write-Host 'Select your Pi model and Raspberry Pi OS Lite (64-bit Trixie).'
        Write-Host 'Set a unique hostname, username, password, Wi-Fi and country. Enable SSH with password.'
        Write-Host 'Verify after writing. Insert into the Pi, power on and wait for first boot. Then use option 3.'
        $word='REIMAGE'
    }
    if ((Read-Host "Type $word to proceed to Imager") -cne $word) { return }
    foreach ($base in @($env:ProgramFiles,${env:ProgramFiles(x86)})) {
        if ($base) {
            $exe=Join-Path $base 'Raspberry Pi Ltd\Imager\rpi-imager.exe'
            if (Test-Path -LiteralPath $exe) { Start-Process $exe; return }
        }
    }
    Write-Host 'Open Raspberry Pi Imager from Start, or download from the official page opening now.'
    Start-Process 'https://www.raspberrypi.com/software/'
}

function Install-Player {
    $target=Read-Host 'Dedicated Pi SSH login, for example display@lobby.local'
    if ($target -notmatch '^[a-z_][a-z0-9_-]*@[a-z0-9][a-z0-9.-]*$') { throw 'Invalid login.' }
    $portal='https://first-commerce-screens.long-paper-dd7f.workers.dev'
    Start-Process $portal
    Write-Host 'In Screens, publish your physical screen and open Pair this player.'
    Write-Host "Enter $portal at the portal prompt, then paste the private token at the hidden prompt."
    Write-Host 'Verify the SSH fingerprint before accepting. Use the Pi password when requested.'
    $dir='commerce-'+[guid]::NewGuid().ToString('N')
    scp.exe -r "$PSScriptRoot\player" "${target}:$dir"
    if ($LASTEXITCODE) { throw 'Copy failed. Check Windows OpenSSH Client, Pi address and Wi-Fi.' }
    ssh.exe -t $target "cd $dir && bash install.sh"
    if ($LASTEXITCODE) { throw 'Installation failed. Review output above.' }
    if ((Read-Host "Type REBOOT to restart $target") -ceq 'REBOOT') {
        ssh.exe -t $target 'sudo reboot'
    }
}

if ($Library) { return }
if ($Backup) {
    try { Backup-Player } catch { Write-Warning $_.Exception.Message }
    [void](Read-Host 'Press Enter to close')
    return
}
while ($true) {
    Write-Host "`nFIRST COMMERCE  |  Raspberry Pi setup" -ForegroundColor Cyan
    Write-Host 'Cancel Windows format or repair prompts. Keep each card with its own Pi.'
    Write-Host '1  Back up and verify card (administrator)'
    Write-Host '2  Prepare verified card with Raspberry Pi Imager'
    Write-Host '3  Install and pair player over church Wi-Fi'
    Write-Host '4  Restore verified Yodeck backup with Imager'
    Write-Host '5  Open backup folder'
    Write-Host 'Q  Quit'
    try {
        switch (Read-Host 'Choose') {
            '1' { Start-Process powershell.exe -Verb RunAs -Wait -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Backup" }
            '2' { Open-Imager }
            '3' { Install-Player }
            '4' { Open-Imager -Restore }
            '5' { Invoke-Item (Join-Path $env:LOCALAPPDATA 'CommerceBackups') }
            'Q' { return }
        }
    } catch { Write-Warning $_.Exception.Message }
}
