; Instalador do Tampinha para Windows (não pede senha de administrador)
Unicode true
ManifestDPIAware true
SetCompressor /SOLID lzma
!include MUI2.nsh
!include x64.nsh
!include WinVer.nsh
!define CHAVE "Software\Microsoft\Windows\CurrentVersion\Uninstall\Tampinha"
Name "Tampinha"
OutFile "${SAIDA}"
InstallDir "$LOCALAPPDATA\Programs\Tampinha"
RequestExecutionLevel user
BrandingText "Tampinha ${VERSAO}"
VIProductVersion "${VERSAO}.0"
VIAddVersionKey /LANG=1046 "ProductName" "Tampinha"
VIAddVersionKey /LANG=1046 "FileDescription" "Instalador do Tampinha"
VIAddVersionKey /LANG=1046 "FileVersion" "${VERSAO}"
VIAddVersionKey /LANG=1046 "LegalCopyright" "Tampinha"
!define MUI_ICON "${ICONE}"
!define MUI_UNICON "${ICONE}"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Tampinha.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Abrir o Tampinha"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "PortugueseBR"

Function .onInit
  ${IfNot} ${RunningX64}
  ${OrIfNot} ${AtLeastWin10}
    MessageBox MB_ICONSTOP "O Tampinha precisa do Windows 10 ou 11 de 64 bits." /SD IDOK
    Abort
  ${EndIf}
FunctionEnd
!macro FECHAR
  nsExec::Exec 'taskkill /IM Tampinha.exe'
  Sleep 1200
  nsExec::Exec 'taskkill /F /IM Tampinha.exe'
  Sleep 400
!macroend

Section
  !insertmacro FECHAR
  SetOutPath "$INSTDIR"
  File /r "${PASTA}/*"
  WriteUninstaller "$INSTDIR\Desinstalar.exe"
  CreateShortCut "$DESKTOP\Tampinha.lnk" "$INSTDIR\Tampinha.exe"
  CreateShortCut "$SMPROGRAMS\Tampinha.lnk" "$INSTDIR\Tampinha.exe"
  WriteRegStr HKCU "${CHAVE}" "DisplayName" "Tampinha"
  WriteRegStr HKCU "${CHAVE}" "DisplayVersion" "${VERSAO}"
  WriteRegStr HKCU "${CHAVE}" "DisplayIcon" "$INSTDIR\Tampinha.exe"
  WriteRegStr HKCU "${CHAVE}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${CHAVE}" "UninstallString" '"$INSTDIR\Desinstalar.exe"'
  WriteRegDWORD HKCU "${CHAVE}" "NoModify" 1
  WriteRegDWORD HKCU "${CHAVE}" "NoRepair" 1
SectionEnd

; Tira o programa, mas deixa os dados da loja (%APPDATA%\Tampinha): pode haver venda esperando envio.
; Só apaga as pastas e arquivos que este instalador criou.
Section "Uninstall"
  IfFileExists "$INSTDIR\Tampinha.exe" +2
    Abort
  !insertmacro FECHAR
  Delete "$DESKTOP\Tampinha.lnk"
  Delete "$SMPROGRAMS\Tampinha.lnk"
  DeleteRegKey HKCU "${CHAVE}"
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  Delete "$INSTDIR\*.*"
  RMDir "$INSTDIR"
SectionEnd
