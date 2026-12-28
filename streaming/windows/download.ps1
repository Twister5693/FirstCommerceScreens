$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$dir = $env:FCS_STAGE
$zip = Join-Path $dir 'ffmpeg.zip'
Invoke-WebRequest -UseBasicParsing -Uri 'https://github.com/GyanD/codexffmpeg/releases/download/9.1/ffmpeg-9.1-essentials_build.zip' -OutFile $zip
if ((Get-FileHash -Algorithm SHA256 -LiteralPath $zip).Hash -ne 'b9bbbb3acece000cbeec994f856649354e52c773807841e78908374b24d658fd') { throw 'Unexpected FFmpeg checksum' }
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [IO.Compression.ZipFile]::OpenRead($zip)
try {
 [IO.Compression.ZipFileExtensions]::ExtractToFile($archive.GetEntry('ffmpeg-9.1-essentials_build/bin/ffmpeg.exe'), (Join-Path $dir 'ffmpeg.exe'))
 [IO.Compression.ZipFileExtensions]::ExtractToFile($archive.GetEntry('ffmpeg-9.1-essentials_build/LICENSE'), (Join-Path $dir 'FFmpeg-LICENSE.txt'))
} finally { $archive.Dispose() }
