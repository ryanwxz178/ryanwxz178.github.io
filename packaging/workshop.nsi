Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
!include "LogicLib.nsh"

Name "小件工坊 · Little Workshop"
OutFile "..\out\LittleWorkshop-${VERSION}-windows-x64-setup.exe"
InstallDir "$LOCALAPPDATA\Programs\LittleWorkshop"
RequestExecutionLevel user
!ifdef SIGN_UNINSTALLER
  !uninstfinalize 'pwsh.exe -NoProfile -NonInteractive -File "..\scripts\authenticode.ps1" -Path "%1"' = 0
!endif
SetCompressor /SOLID lzma
ManifestDPIAware true
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Little Workshop"
VIAddVersionKey "FileDescription" "小件工坊 · Little Workshop 安装程序"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "© 2026 Little Workshop"
!define MUI_ICON "app.ico"
!define MUI_UNICON "app.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\little-workshop.exe"
!define UNKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\LittleWorkshop"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "SimpChinese"
LangString WrongOS ${LANG_ENGLISH} "Requires Windows 10 version 1703 (build 15063) or later, 64-bit."
LangString WrongOS ${LANG_SIMPCHINESE} "需要 64 位 Windows 10 版本 1703（内部版本 15063）或更高版本。"

!include "WinVer.nsh"
Function .onInit
  ${IfNot} ${RunningX64}
  ${OrIfNot} ${AtLeastWin10}
    MessageBox MB_ICONSTOP "$(WrongOS)" /SD IDOK
    Abort
  ${EndIf}
  ; GPUI imports the ICU library shipped with Windows starting in 1703.
  SetRegView 64
  ReadRegStr $0 HKLM "SOFTWARE\Microsoft\Windows NT\CurrentVersion" "CurrentBuildNumber"
  ${If} $0 < 15063
    MessageBox MB_ICONSTOP "$(WrongOS)" /SD IDOK
    Abort
  ${EndIf}
FunctionEnd

Section
  SetRegView 64
  SetOutPath "$INSTDIR"
  File "..\out\little-workshop.exe"
  File "..\out\native-licenses.txt"
  SetOutPath "$INSTDIR\PhotoCraft"
  File "..\out\PhotoCraft\*"
  SetOutPath "$INSTDIR"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\小件工坊.lnk" "$INSTDIR\little-workshop.exe"
  CreateShortcut "$DESKTOP\小件工坊.lnk" "$INSTDIR\little-workshop.exe"
  WriteRegStr HKCU "${UNKEY}" "DisplayName" "小件工坊 · Little Workshop"
  WriteRegStr HKCU "${UNKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNKEY}" "DisplayIcon" "$INSTDIR\little-workshop.exe"
  WriteRegStr HKCU "${UNKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${UNKEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegStr HKCU "${UNKEY}" "URLInfoAbout" "https://ryanwxz178.github.io/"
  WriteRegDWORD HKCU "${UNKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNKEY}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  SetRegView 64
  Delete "$SMPROGRAMS\小件工坊.lnk"
  Delete "$DESKTOP\小件工坊.lnk"
  Delete "$INSTDIR\little-workshop.exe"
  Delete "$INSTDIR\native-licenses.txt"
  !include "..\out\photo-remove.nsh"
  RMDir "$INSTDIR\PhotoCraft"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${UNKEY}"
SectionEnd
