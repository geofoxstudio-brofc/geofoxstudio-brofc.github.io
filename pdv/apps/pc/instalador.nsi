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
!ifdef LEVE
; Instalador leve: busca as partes grandes nos sites oficiais e confere cada uma pela soma SHA-256 antes de usar.
; Tudo é baixado e montado numa pasta temporária: se faltar internet, a versão que já estava no PC continua como estava.
Var Url
Var Arq
Var Soma
Var Total
Var Nome
!macro PARAR_AQUI TEXTO
  MessageBox MB_ICONSTOP "${TEXTO}$\n$\nNada foi mudado neste PC." /SD IDOK
  SetErrorLevel 2
  Abort "Não instalado."
!macroend
Function Confere ; $0 = 0 quando $Arq é exatamente o arquivo esperado
  nsExec::Exec 'cmd /c certutil -hashfile "$Arq" SHA256 | "$SYSDIR\find.exe" /I "$Soma"'
  Pop $0
FunctionEnd
Function Baixar
  DetailPrint "Baixando $Nome ($Total MB)..."
  ${Do}
    StrCpy $R9 0
    ${Do}
      IntOp $R9 $R9 + 1
      StrCpy $R8 ""
      ${If} $R9 > 2 ; redes que bloqueiam a consulta do certificado. O arquivo é conferido pela soma do mesmo jeito
        StrCpy $R8 "--ssl-no-revoke"
      ${EndIf}
      ; O curl do próprio Windows, sem janela. Continua de onde parou se a internet cair.
      StrCpy $R7 '"$WINDIR\Sysnative\curl.exe" -s -S -L --fail --connect-timeout 30 --speed-limit 1000 --speed-time 60 $R8 -C - -o "$Arq" "$Url"'
      System::Call '*(i68,i0,i0,i0,i0,i0,i0,i0,i0,i0,i0,i0,i0,i0,i0,i0,i0)p.r4'
      System::Call '*(i0,i0,i0,i0)p.r5'
      System::Call 'kernel32::CreateProcessW(p0,w R7,p0,p0,i0,i0x08000000,p0,w "$PLUGINSDIR",p r4,p r5)i.r6'
      ${If} $6 <> 0
        System::Call '*$5(p.r6,p.r7)'
        ${Do}
          System::Call 'kernel32::WaitForSingleObject(p r6,i500)i.r0'
          System::Call 'kernel32::CreateFileW(w "$PLUGINSDIR\$Arq",i0x80000000,i7,p0,i3,i0,p0)p.r1'
          ${If} $1 <> -1
            System::Call 'kernel32::GetFileSize(p r1,p0)i.r2'
            System::Call 'kernel32::CloseHandle(p r1)'
            IntOp $2 $2 / 1000000
            SetDetailsPrint textonly
            DetailPrint "Baixando $Nome: $2 de $Total MB"
            SetDetailsPrint both
          ${EndIf}
        ${LoopUntil} $0 <> 258
        System::Call 'kernel32::GetExitCodeProcess(p r6,*i.r3)'
        System::Call 'kernel32::CloseHandle(p r6)'
        System::Call 'kernel32::CloseHandle(p r7)'
      ${Else}
        StrCpy $3 1
      ${EndIf}
      System::Free $4
      System::Free $5
      Call Confere
      ${If} $0 = 0
        Return
      ${EndIf}
      ${If} $3 = 0 ; chegou inteiro, mas não é o arquivo certo
      ${OrIf} $3 = 22
      ${OrIf} $3 = 33
        Delete "$Arq"
      ${EndIf}
      DetailPrint "A internet falhou (código $3). Tentando de novo..."
      Sleep 2500
    ${LoopUntil} $R9 >= 6
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Não consegui baixar uma parte do programa. Confira se este PC está com internet e clique em Repetir. O que já baixou não se perde." /SD IDCANCEL IDRETRY repetir
    SetErrorLevel 2
    DetailPrint "Nada foi mudado neste PC."
    Abort "Não instalado: faltou internet."
    repetir:
  ${Loop}
FunctionEnd
Function Preparar
  ${IfNot} ${FileExists} "$WINDIR\Sysnative\curl.exe"
  ${OrIfNot} ${FileExists} "$WINDIR\Sysnative\tar.exe"
    !insertmacro PARAR_AQUI "Este Windows está desatualizado. Rode o Windows Update e abra o instalador de novo."
  ${EndIf}
  InitPluginsDir
  SetOutPath "$PLUGINSDIR"
  File "/oname=lista.txt" "${LISTA}"
  File "/oname=remendo.pat" "${REMENDO}"
  CreateDirectory "$PLUGINSDIR\n\resources\app\pg"
  StrCpy $Url "${E_URL}"
  StrCpy $Arq "e.zip"
  StrCpy $Soma "${E_SOMA}"
  StrCpy $Total "${E_MB}"
  StrCpy $Nome "a base do programa"
  Call Baixar
  StrCpy $Url "${P_URL}"
  StrCpy $Arq "p.tgz"
  StrCpy $Soma "${P_SOMA}"
  StrCpy $Total "${P_MB}"
  StrCpy $Nome "o banco de dados"
  Call Baixar
  DetailPrint "Preparando os arquivos..."
  ; Nomes relativos: o caminho pode ter acento.
  nsExec::Exec '"$WINDIR\Sysnative\tar.exe" -xf e.zip -C n --exclude locales/* --exclude resources/default_app.asar'
  Pop $0
  nsExec::Exec '"$WINDIR\Sysnative\tar.exe" -xf e.zip -C n locales/pt-BR.pak locales/en-US.pak'
  Pop $1
  nsExec::Exec '"$WINDIR\Sysnative\tar.exe" -xf p.tgz -C n/resources/app/pg --strip-components 2 -T lista.txt'
  Pop $2
  vpatch::vpatchfile "$PLUGINSDIR\remendo.pat" "$PLUGINSDIR\n\electron.exe" "$PLUGINSDIR\n\Sistema-Disk.exe"
  Pop $3
  StrCpy $4 "$0 $1 $2 $3"
  SetDetailsPrint none
  Delete "$PLUGINSDIR\n\electron.exe"
  Delete "$PLUGINSDIR\e.zip"
  Delete "$PLUGINSDIR\p.tgz"
  SetDetailsPrint both
  StrCpy $Arq "n\Sistema-Disk.exe"
  StrCpy $Soma "${EXE_SOMA}"
  Call Confere
  ${If} "$0 $4" != "0 0 0 0 OK"
    !insertmacro PARAR_AQUI "Não consegui preparar os arquivos ($4). Confira se há pelo menos 1 GB livre no disco e abra o instalador de novo."
  ${EndIf}
FunctionEnd
!endif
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
!ifdef LEVE
  Call Preparar
!endif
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
!ifdef LEVE
  File /r "${LEVE}/*"
  SetOutPath "$INSTDIR"
  StrCpy $Arq "Sistema-Disk.exe"
  DetailPrint "Colocando os arquivos no lugar..."
  ; O xcopy troca sempre. O robocopy pulava arquivo de mesmo tamanho e mesma data, mesmo com outro conteúdo.
  ${Do}
    StrCpy $1 0
    ${Do}
      nsExec::Exec '"$WINDIR\Sysnative\xcopy.exe" "$PLUGINSDIR\n" "$INSTDIR" /E /I /H /R /K /Y /Q'
      Pop $0
      StrCpy $4 $0
      Call Confere
      ${If} "$4 $0" == "0 0"
        ${ExitDo}
      ${EndIf}
      Sleep 1000
      IntOp $1 $1 + 1
    ${LoopUntil} $1 > 10
    ${If} "$4 $0" == "0 0"
      ${ExitDo}
    ${EndIf}
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Não consegui copiar os arquivos do programa (código $4). Feche o Sistema-Disk, se estiver aberto, e clique em Repetir." /SD IDCANCEL IDRETRY copiar
    SetErrorLevel 2
    Abort "A instalação não terminou. Abra o instalador de novo."
    copiar:
  ${Loop}
!else
  File /r "${PASTA}/*"
!endif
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
