. "$PSScriptRoot/Setup.ps1" -Library
$ProgressPreference='SilentlyContinue'
$fixture=Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString())
[void][IO.Directory]::CreateDirectory($fixture)
function Expect-Failure($action,$pattern) {
    try { & $action } catch { if ($_.Exception.Message -match $pattern) { return }; throw }
    throw "Expected $pattern"
}
try {
    $bytes=New-Object byte[] (4MB+512)
    [Random]::new().NextBytes($bytes)
    $reader={ [IO.MemoryStream]::new($bytes) }
    $image="$fixture/test.img"
    Save-Card $reader $bytes.Length $image
    Confirm-Image $image
    Expect-Failure { Save-Card $reader $bytes.Length $image } 'existing backup'
    [IO.File]::AppendAllText($image,'changed')
    Expect-Failure { Confirm-Image $image } 'verification failed'
    Expect-Failure { Save-Card $reader ($bytes.Length+512) "$fixture/short.img" } 'Incomplete'
    Expect-Failure { Save-Card { $bytes[0]=$bytes[0] -bxor 1; & $reader } $bytes.Length "$fixture/change.img" } 'changed between'
    Write-Host 'All backup tests passed'
} finally { [IO.Directory]::Delete($fixture,$true) }
