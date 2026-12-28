Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
!include "WinVer.nsh"
Name "First Commerce Screens Relay"
OutFile "First-Commerce-Relay-Setup.exe"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\First Commerce Screens Relay"
SetCompressor /SOLID lzma
ShowInstDetails show
!define MENU "$SMPROGRAMS\First Commerce Screens Relay"
!define ARP "Software\Microsoft\Windows\CurrentVersion\Uninstall\FirstCommerceRelay"
!define MUI_WELCOMEPAGE_TITLE "Install the church screen relay"
!define MUI_WELCOMEPAGE_TEXT "Install between broadcasts with OBS closed. This adds a separate local relay for this Windows account.$\r$\n$\r$\nOBS, Restream, plugins, stream keys, firewall settings and system PATH stay untouched. Nothing starts broadcasting.$\r$\n$\r$\nSetup downloads FFmpeg from GitHub (about 85 MB). Allow 400 MB of free space. Use the account that runs OBS."
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_TITLE "Relay installed and stopped"
!define MUI_FINISHPAGE_TEXT "Open First Commerce Screens Relay in Start. Read the rehearsal guide before starting the relay.$\r$\n$\r$\nYour existing broadcast is unchanged. The relay will receive nothing until a separate local output is added later."
!define MUI_FINISHPAGE_SHOWREADME "$INSTDIR\Read me.txt"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_OK "Requires Windows 10 or 11 x64."
    Abort
  ${EndIf}
  ${IfNot} ${AtLeastWin10}
    MessageBox MB_OK "Requires Windows 10 or 11 x64."
    Abort
  ${EndIf}
  StrCpy $INSTDIR "$LOCALAPPDATA\First Commerce Screens Relay"
  IfFileExists "$INSTDIR\*.*" occupied
  IfFileExists "${MENU}\*.*" occupied
  Return
  occupied:
  MessageBox MB_OK "An installation folder or shortcut group already exists. Setup will not overwrite it."
  Abort
FunctionEnd

Section
  InitPluginsDir
  SetOutPath "$PLUGINSDIR"
  DetailPrint "Checking for OBS. No running process will be changed."
  nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -Command "if (Get-Process -Name obs64,obs32,obs -ErrorAction SilentlyContinue) {exit 1}; exit 0"'
  Pop $0
  StrCmp $0 "0" +3
  MessageBox MB_OK "OBS is running or setup could not check it. Leave any broadcast running and try setup later with OBS closed."
  Abort
  DetailPrint "Downloading FFmpeg 9.1 and verifying SHA-256. This may take several minutes."
  System::Call 'kernel32::SetEnvironmentVariable(t "FCS_STAGE", t "$PLUGINSDIR") i.r0'
  !include "download.nsh"
  Pop $0
  StrCmp $0 "0" +3
  MessageBox MB_OK "Download or verification failed. Check internet access to GitHub and retry later. No relay installed."
  Abort
  SetOutPath "$INSTDIR"
  ClearErrors
  CopyFiles /SILENT "$PLUGINSDIR\ffmpeg.exe" "$INSTDIR"
  CopyFiles /SILENT "$PLUGINSDIR\FFmpeg-LICENSE.txt" "$INSTDIR"
  File "mediamtx.exe"
  File "MediaMTX-LICENSE.txt"
  File "mediamtx.yml"
  File "Start.cmd"
  File "Check.cmd"
  File "Read me.txt"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  IfErrors failed
  CreateDirectory "${MENU}"
  CreateShortcut "${MENU}\Start relay.lnk" "$INSTDIR\Start.cmd" "" "" 0 SW_SHOWMINIMIZED
  CreateShortcut "${MENU}\Check relay and feed address.lnk" "$INSTDIR\Check.cmd"
  CreateShortcut "${MENU}\Rehearsal guide.lnk" "$INSTDIR\Read me.txt"
  CreateShortcut "${MENU}\Uninstall.lnk" "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "${ARP}" "DisplayName" "First Commerce Screens Relay"
  WriteRegStr HKCU "${ARP}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  IfErrors failed
  Goto done
  failed:
  MessageBox MB_OK "Setup could not finish writing files. Do not start the relay. Use Uninstall.exe in the installation folder if available."
  Abort
  done:
SectionEnd

Section "Uninstall"
  nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -Command "if (Get-Process -Name mediamtx -ErrorAction SilentlyContinue) {exit 1}; exit 0"'
  Pop $0
  StrCmp $0 "0" +3
  MessageBox MB_OK "MediaMTX is running or could not be checked. Uninstall later when the relay is stopped. No processes were terminated."
  Abort
  Delete "$INSTDIR\ffmpeg.exe"
  Delete "$INSTDIR\FFmpeg-LICENSE.txt"
  Delete "$INSTDIR\mediamtx.exe"
  Delete "$INSTDIR\MediaMTX-LICENSE.txt"
  Delete "$INSTDIR\mediamtx.yml"
  Delete "$INSTDIR\Start.cmd"
  Delete "$INSTDIR\Check.cmd"
  Delete "$INSTDIR\Read me.txt"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  Delete "${MENU}\Start relay.lnk"
  Delete "${MENU}\Check relay and feed address.lnk"
  Delete "${MENU}\Rehearsal guide.lnk"
  Delete "${MENU}\Uninstall.lnk"
  RMDir "${MENU}"
  DeleteRegKey HKCU "${ARP}"
SectionEnd
