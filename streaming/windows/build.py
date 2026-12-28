"""Build with Python 3 and Unicode NSIS 3. Run from streaming/windows."""
import hashlib, os, pathlib, shutil, subprocess, tempfile, urllib.request, zipfile
P = pathlib.Path
with tempfile.TemporaryDirectory() as tmp:
    out = P(tmp)
    archive = os.environ.get("MEDIAMTX_ZIP")
    if not archive:
        archive = out / "mt.zip"
        urllib.request.urlretrieve("https://github.com/bluenviron/mediamtx/releases/download/v1.23.0/mediamtx_v1.23.0_windows_amd64.zip", archive)
    assert hashlib.sha256(P(archive).read_bytes()).hexdigest() == "4bd2a2d5347c9644faa1479aacfb6bd7d376870f4b27a60de829ac8d3c5a1534"
    with zipfile.ZipFile(archive) as z:
        z.extract("mediamtx.exe", out)
        (out / "MediaMTX-LICENSE.txt").write_bytes(z.read("LICENSE"))
    for name in ["Start.cmd", "Check.cmd", "Read me.txt", "setup.nsi"]:
        (out / name).write_bytes(P(name).read_text().replace("\n","\r\n").encode("ascii"))
    config = P("../mediamtx.yml").read_text().replace("runOnAvailable: ffmpeg ",r"runOnAvailable: .\ffmpeg.exe ")
    (out / "mediamtx.yml").write_text("api: true\napiAddress: 127.0.0.1:9997\n"+config.replace("      - action: publish","      - action: api\n      - action: publish"))
    # Separate commands keep both invocations below NSIS's 1024-character limit.
    script = P("download.ps1").read_text()
    first, second = script.split("Add-Type",1)
    prefix = first.split("Invoke-WebRequest",1)[0]
    with (out/"download.nsh").open("w") as f:
        for i, block in enumerate([first,prefix+"Add-Type"+second]):
            cmd = block.strip().replace("try {\n","try { ").replace("\n} finally"," } finally").replace("\n","; ").replace("$","$$")
            assert len(cmd)<840
            f.write("""nsExec::ExecToLog '"$SYSDIR\\WindowsPowerShell\\v1.0\\powershell.exe" -NoProfile -NonInteractive -Command "%s"'\n""" % cmd.replace("'","$\\'"))
            if i==0:
                f.write('Pop $0\nStrCmp $0 "0" +3\nMessageBox MB_OK "Could not download and verify FFmpeg. No relay installed."\nAbort\n')
    subprocess.run(["makensis","-V2","setup.nsi"],cwd=out,check=True)
    shutil.copy(out/"First-Commerce-Relay-Setup.exe",P(os.environ.get("OUTPUT_DIR",".")))
