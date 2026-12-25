; Instalador do Sistema-Disk para Windows. Só pede permissão uma vez, para o Windows deixar os celulares do Wi-Fi falarem com este PC.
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
; Até a versão 1.1 o programa se chamava Tampinha: este instalador fecha e tira o antigo, sem mexer nos dados.
!define CHAVE_ANTIGA "Software\Microsoft\Windows\CurrentVersion\Uninstall\Tampinha"
!define PARTIDA "Software\Microsoft\Windows\CurrentVersion\Run"
!define CHAVE "Software\Microsoft\Windows\CurrentVersion\Uninstall\Sistema-Disk"
Name "Sistema-Disk"
OutFile "${SAIDA}"
InstallDir "$LOCALAPPDATA\Programs\Sistema-Disk"
RequestExecutionLevel user
BrandingText "Sistema-Disk ${VERSAO}"
VIProductVersion "${VERSAO}.0"
VIAddVersionKey /LANG=1046 "ProductName" "Sistema-Disk"
VIAddVersionKey /LANG=1046 "FileDescription" "Instalador do Sistema-Disk"
VIAddVersionKey /LANG=1046 "FileVersion" "${VERSAO}"
VIAddVersionKey /LANG=1046 "LegalCopyright" "Sistema-Disk"
!define MUI_ICON "${ICONE}"
!define MUI_UNICON "${ICONE}"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Sistema-Disk.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Abrir o Sistema-Disk"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "PortugueseBR"

Function .onInit
  ${IfNot} ${RunningX64}
  ${OrIfNot} ${AtLeastWin10}
    MessageBox MB_ICONSTOP "O Sistema-Disk precisa do Windows 10 ou 11 de 64 bits." /SD IDOK
    Abort
  ${EndIf}
FunctionEnd
; Fecha direito: o programa desliga o banco antes de sair. Se não responder, fecha à força e o banco se recupera na próxima vez.
!macro PARAR_BANCO PASTA DADOS
  ${If} ${FileExists} "${DADOS}\loja\banco\postmaster.pid"
    nsExec::Exec '"${PASTA}\resources\app\pg\bin\pg_ctl.exe" stop -D "${DADOS}\loja\banco" -m fast -w -t 40'
    Pop $0
  ${EndIf}
!macroend
!macro FECHAR PASTA EXE
  ${If} ${FileExists} "${PASTA}\resources\app\servidor.js"
    DetailPrint "Fechando o programa aberto..."
    nsExec::Exec '"${PASTA}\${EXE}" --desligar'
    Pop $0
    StrCpy $1 0
    ${Do}
      nsExec::Exec 'cmd /c tasklist /FI "IMAGENAME eq ${EXE}" | find /I "${EXE}"'
      Pop $0
      ${If} $0 != 0
        ${ExitDo}
      ${EndIf}
      Sleep 1000
      IntOp $1 $1 + 1
    ${LoopUntil} $1 > 45
  ${EndIf}
  nsExec::Exec 'taskkill /IM ${EXE}'
  Pop $0
  Sleep 1200
  nsExec::Exec 'taskkill /F /IM ${EXE}'
  Pop $0
  Sleep 400
  !insertmacro PARAR_BANCO "${PASTA}" "$APPDATA\Tampinha"
  !insertmacro PARAR_BANCO "${PASTA}" "$APPDATA\Sistema-Disk"
!macroend

Section
  ReadRegStr $2 HKCU "${CHAVE_ANTIGA}" "InstallLocation"
  ${If} $2 != ""
  ${AndIfNot} ${FileExists} "$2\Tampinha.exe"
    StrCpy $2 ""
  ${EndIf}
  ${If} $2 != ""
    !insertmacro FECHAR "$2" "Tampinha.exe"
  ${EndIf}
  !insertmacro FECHAR "$INSTDIR" "Sistema-Disk.exe"
  SetOutPath "$INSTDIR"
  File /r "${PASTA}/*"
  WriteUninstaller "$INSTDIR\Desinstalar.exe"
  CreateShortCut "$DESKTOP\Sistema-Disk.lnk" "$INSTDIR\Sistema-Disk.exe"
  CreateShortCut "$SMPROGRAMS\Sistema-Disk.lnk" "$INSTDIR\Sistema-Disk.exe"
  WriteRegStr HKCU "${CHAVE}" "DisplayName" "Sistema-Disk"
  WriteRegStr HKCU "${CHAVE}" "DisplayVersion" "${VERSAO}"
  WriteRegStr HKCU "${CHAVE}" "DisplayIcon" "$INSTDIR\Sistema-Disk.exe"
  WriteRegStr HKCU "${CHAVE}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${CHAVE}" "UninstallString" '"$INSTDIR\Desinstalar.exe"'
  WriteRegDWORD HKCU "${CHAVE}" "NoModify" 1
  WriteRegDWORD HKCU "${CHAVE}" "NoRepair" 1
  ; O novo já está no lugar: agora sai o programa antigo. Só as pastas e arquivos que o instalador dele criou.
  ${If} $2 != ""
    Delete "$DESKTOP\Tampinha.lnk"
    Delete "$SMPROGRAMS\Tampinha.lnk"
    DeleteRegKey HKCU "${CHAVE_ANTIGA}"
    DeleteRegValue HKCU "${PARTIDA}" "Tampinha"
    ${If} $2 == $INSTDIR
      Delete "$2\Tampinha.exe"
    ${Else}
      RMDir /r "$2\resources"
      RMDir /r "$2\locales"
      Delete "$2\*.*"
      RMDir "$2"
    ${EndIf}
    ClearErrors
  ${EndIf}
  nsExec::Exec '"$SYSDIR\netsh.exe" advfirewall firewall show rule name=Sistema-Disk'
  Pop $0
  ${If} $0 != 0
    StrCpy $3 'advfirewall firewall add rule name="Sistema-Disk" dir=in action=allow program="$INSTDIR\Sistema-Disk.exe" profile=any remoteip=localsubnet'
    nsExec::Exec '"$SYSDIR\netsh.exe" advfirewall firewall show rule name=Tampinha'
    Pop $0
    ${If} $0 == 0 ; a permissão do programa antigo passa para este
      StrCpy $3 'advfirewall firewall set rule name="Tampinha" new name="Sistema-Disk" program="$INSTDIR\Sistema-Disk.exe"'
    ${EndIf}
    DetailPrint "O Windows vai perguntar se pode liberar o Sistema-Disk para os celulares do Wi-Fi. Responda Sim."
    ExecShellWait "runas" "$SYSDIR\netsh.exe" '$3' SW_HIDE
    ClearErrors ; quem responder Não pode liberar depois, em Conectar dispositivos
  ${EndIf}
SectionEnd

; Tira o programa, mas deixa os dados da loja (%APPDATA%\Sistema-Disk, ou \Tampinha de quem começou antes): pode haver venda esperando envio.
; Só apaga as pastas e arquivos que este instalador criou.
Section "Uninstall"
  IfFileExists "$INSTDIR\Sistema-Disk.exe" +2
    Abort
  !insertmacro FECHAR "$INSTDIR" "Sistema-Disk.exe"
  Delete "$DESKTOP\Sistema-Disk.lnk"
  Delete "$SMPROGRAMS\Sistema-Disk.lnk"
  DeleteRegKey HKCU "${CHAVE}"
  DeleteRegValue HKCU "${PARTIDA}" "Sistema-Disk"
  ExecShellWait "runas" "$SYSDIR\netsh.exe" 'advfirewall firewall delete rule name="Sistema-Disk"' SW_HIDE
  ClearErrors
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  Delete "$INSTDIR\*.*"
  RMDir "$INSTDIR"
SectionEnd
