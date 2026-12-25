; Instalador do Tampinha para Windows. Só pede permissão uma vez, para o Windows deixar os celulares do Wi-Fi falarem com este PC.
Unicode true
ManifestDPIAware true
!ifdef RAPIDO ; só nos testes: arquivo maior, pronto em segundos
SetCompressor zlib
!else
SetCompressor /SOLID lzma
!endif
!include MUI2.nsh
!include x64.nsh
!include WinVer.nsh
!include LogicLib.nsh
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
; Fecha direito: o Tampinha desliga o banco antes de sair. Se não responder, fecha à força e o banco se recupera na próxima vez.
!macro FECHAR
  ${If} ${FileExists} "$INSTDIR\resources\app\servidor.js"
    DetailPrint "Fechando o Tampinha aberto..."
    nsExec::Exec '"$INSTDIR\Tampinha.exe" --desligar'
    StrCpy $1 0
    ${Do}
      nsExec::Exec 'cmd /c tasklist /FI "IMAGENAME eq Tampinha.exe" | find /I "Tampinha.exe"'
      Pop $0
      ${If} $0 != 0
        ${ExitDo}
      ${EndIf}
      Sleep 1000
      IntOp $1 $1 + 1
    ${LoopUntil} $1 > 45
  ${EndIf}
  nsExec::Exec 'taskkill /IM Tampinha.exe'
  Sleep 1200
  nsExec::Exec 'taskkill /F /IM Tampinha.exe'
  Sleep 400
  ${If} ${FileExists} "$APPDATA\Tampinha\loja\banco\postmaster.pid"
    nsExec::Exec '"$INSTDIR\resources\app\pg\bin\pg_ctl.exe" stop -D "$APPDATA\Tampinha\loja\banco" -m fast -w -t 40'
  ${EndIf}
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
  nsExec::Exec '"$SYSDIR\netsh.exe" advfirewall firewall show rule name=Tampinha'
  Pop $0
  ${If} $0 != 0
    DetailPrint "O Windows vai perguntar se pode liberar o Tampinha para os celulares do Wi-Fi. Responda Sim."
    ExecShellWait "runas" "$SYSDIR\netsh.exe" 'advfirewall firewall add rule name="Tampinha" dir=in action=allow program="$INSTDIR\Tampinha.exe" profile=any remoteip=localsubnet' SW_HIDE
    ClearErrors ; quem responder Não pode liberar depois, em Ajustes, Aparelhos
  ${EndIf}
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
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Tampinha"
  ExecShellWait "runas" "$SYSDIR\netsh.exe" 'advfirewall firewall delete rule name="Tampinha"' SW_HIDE
  ClearErrors
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  Delete "$INSTDIR\*.*"
  RMDir "$INSTDIR"
SectionEnd
