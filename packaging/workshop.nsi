Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
!include "LogicLib.nsh"

Name "小件工坊 · Little Workshop"
OutFile "..\dist\LittleWorkshop-${VERSION}-windows-x64-setup.exe"
InstallDir "$LOCALAPPDATA\Programs\LittleWorkshop"
RequestExecutionLevel user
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
!define WVKEY "Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "SimpChinese"
LangString WrongOS ${LANG_ENGLISH} "Requires 64-bit Windows 10 or later."
LangString WrongOS ${LANG_SIMPCHINESE} "需要 64 位 Windows 10 或更高版本。"
LangString RuntimeError ${LANG_ENGLISH} "Could not install Microsoft Edge WebView2. Check your network and run setup again."
LangString RuntimeError ${LANG_SIMPCHINESE} "未能安装 Microsoft Edge WebView2，请检查网络后重新运行安装程序。"
LangString RuntimeInstall ${LANG_ENGLISH} "Installing Microsoft Edge WebView2…"
LangString RuntimeInstall ${LANG_SIMPCHINESE} "正在安装 Microsoft Edge WebView2…"

!include "WinVer.nsh"
Function .onInit
  ${IfNot} ${RunningX64}
  ${OrIfNot} ${AtLeastWin10}
    MessageBox MB_ICONSTOP "$(WrongOS)" /SD IDOK
    Abort
  ${EndIf}
FunctionEnd

Function WebViewInstalled
  SetRegView 32
  ReadRegStr $0 HKLM "${WVKEY}" "pv"
  ${If} $0 == ""
  ${OrIf} $0 == "0.0.0.0"
    ReadRegStr $0 HKCU "${WVKEY}" "pv"
  ${EndIf}
  SetRegView 64
FunctionEnd

Section
  Call WebViewInstalled
  ${If} $0 == ""
  ${OrIf} $0 == "0.0.0.0"
    InitPluginsDir
    SetOutPath "$PLUGINSDIR"
    File "..\build\MicrosoftEdgeWebview2Setup.exe"
    DetailPrint "$(RuntimeInstall)"
    ExecWait '"$PLUGINSDIR\MicrosoftEdgeWebview2Setup.exe" /silent /install' $1
    Call WebViewInstalled
    ${If} $0 == ""
    ${OrIf} $0 == "0.0.0.0"
      MessageBox MB_ICONSTOP "$(RuntimeError)" /SD IDOK
      Abort
    ${EndIf}
  ${EndIf}
  SetOutPath "$INSTDIR"
  File "..\target\release\little-workshop.exe"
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
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${UNKEY}"
SectionEnd
