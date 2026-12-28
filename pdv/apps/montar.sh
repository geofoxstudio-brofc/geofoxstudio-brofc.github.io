#!/bin/bash
# Monta o APK e o instalador do Windows.
# Precisa de: aapt2, zipalign, apksigner, dalvik-exchange, javac, makensis e node com o pacote "resedit".
# Uso: SAIDA=pasta TRABALHO=pasta-nova-vazia CHAVE=chave.jks SENHA=... ANDROID_JAR=android.jar \
#      ELECTRON_WIN=electron-...-win32-x64.zip RESEDIT=pasta/node_modules \
#      PG_WIN=@embedded-postgres/windows-x64/native VC=pasta-com-vcruntime140.dll-e-msvcp140.dll PG_NPM=pasta/node_modules-com-postgres bash montar.sh apk|exe|exe-leve
# exe-leve: instalador de poucos MB, que busca o Electron e o Postgres nos sites oficiais na hora de instalar. Precisa também de genpat e de PG_TGZ (o pacote do npm).
set -euo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd); PDV=$(dirname "$AQUI"); T=${TRABALHO:?}
VERSAO=$(sed -n 's/.*android:versionName="\([^"]*\)".*/\1/p' "$AQUI/android/AndroidManifest.xml")
mkdir -p "${SAIDA:?}"; mkdir "$T"; mkdir "$T/app"
(cd "$PDV" && cp -r config.js estilo.css index.html manifest.webmanifest icones js sql vendor "$T/app/")
echo "window.PDV = { local: true };" > "$T/app/config.js" # nos aplicativos o servidor é o PC da loja
cd "$T"

if [ "$1" = apk ]; then
  mkdir comp classes assets; cp -r app assets/app
  aapt2 compile --dir "$AQUI/android/res" -o comp/res.zip
  aapt2 link -o base.apk -I "$ANDROID_JAR" --manifest "$AQUI/android/AndroidManifest.xml" -A assets --auto-add-overlay comp/res.zip
  mkdir moldes; javac -nowarn -Xlint:-options --release 8 -d moldes "$AQUI/android/moldes/android/webkit/RenderProcessGoneDetail.java"
  javac -nowarn -Xlint:-options --release 8 -encoding UTF-8 -cp "$ANDROID_JAR:moldes" -d classes "$AQUI"/android/src/br/com/tampinha/pdv/*.java
  dalvik-exchange --dex --min-sdk-version=26 --output=classes.dex classes
  zip -qj base.apk classes.dex; zipalign -f 4 base.apk pronto.apk
  apksigner sign --ks "$CHAVE" --ks-pass env:SENHA --v4-signing-enabled false --out "$SAIDA/Sistema-Disk-$VERSAO.apk" pronto.apk
else
  mkdir win; (cd win && unzip -q "$ELECTRON_WIN" -x 'locales/*' 'resources/default_app.asar' && unzip -q "$ELECTRON_WIN" locales/pt-BR.pak locales/en-US.pak)
  mv win/electron.exe win/Sistema-Disk.exe
  mkdir -p win/resources/app; cp "$AQUI"/pc/{main.js,preload.js,rede.js,servidor.js,icone.ico} win/resources/app/; mv app win/resources/app/app
  # O banco: só o que o Sistema-Disk usa do Postgres, mais as duas peças da Microsoft que nem todo Windows tem.
  B=win/resources/app/pg; mkdir -p $B/{bin,lib,share} win/resources/app/node_modules; cp -r "$PG_NPM/postgres" win/resources/app/node_modules/
  cp "$PG_WIN"/bin/{postgres.exe,initdb.exe,pg_ctl.exe,icudt67.dll,icuin67.dll,icuuc67.dll,libcrypto-3-x64.dll,libssl-3-x64.dll,libiconv-2.dll,libintl-9.dll,liblz4.dll,libpq.dll,libxml2.dll,libxslt.dll,libzstd.dll,zlib1.dll} "$VC"/{vcruntime140.dll,vcruntime140_1.dll,msvcp140.dll} $B/bin/
  cp "$PG_WIN"/lib/{pgcrypto,plpgsql,dict_snowball}.dll $B/lib/; (cd "$PG_WIN/share" && ls | grep -vx 'locale\|extension\|doc' | xargs -I{} cp -r {} "$T/$B/share/"); mkdir $B/share/extension; cp "$PG_WIN"/share/extension/{plpgsql,pgcrypto}* $B/share/extension/
  echo "{\"name\":\"sistema-disk\",\"productName\":\"Sistema-Disk\",\"version\":\"$VERSAO\",\"main\":\"main.js\"}" > win/resources/app/package.json
  NODE_PATH="$RESEDIT" node "$AQUI/pc/marca.cjs" win/Sistema-Disk.exe "$AQUI/pc/icone.ico" "$VERSAO"
  LEVE=()
  if [ "$1" = exe-leve ]; then
    # Vai no instalador só o que é nosso, mais um remendo que transforma o electron.exe oficial no Sistema-Disk.exe (nome e ícone).
    mkdir cru leve; (cd cru && unzip -q "$ELECTRON_WIN" electron.exe); genpat -B=1024 cru/electron.exe win/Sistema-Disk.exe remendo.pat > /dev/null; mkdir leve/resources; cp -r win/resources/app leve/resources/
    (cd leve/$(echo $B | cut -d/ -f2-) && find . -type f | sed 's|^\./||' | sort | while read -r f; do if [ -f "$PG_WIN/$f" ]; then echo "package/native/$f"; rm "$f"; fi; done) > lista.txt; find leve -type d -empty -delete
    soma() { sha256sum "$1" | cut -d' ' -f1; }; mb() { echo $(($(stat -c %s "$1") / 1000000)); }; e=$(basename "$ELECTRON_WIN"); v=${e#electron-v}; v=${v%-win32-x64.zip}; g=$(basename "$PG_TGZ" .tgz); g=${g##*windows-x64-}
    LEVE=(-DLEVE="$T/leve" -DREMENDO="$T/remendo.pat" -DLISTA="$T/lista.txt" -DEXE_SOMA="$(soma win/Sistema-Disk.exe)"
      -DE_URL="https://github.com/electron/electron/releases/download/v$v/$e" -DE_SOMA="$(soma "$ELECTRON_WIN")" -DE_MB="$(mb "$ELECTRON_WIN")"
      -DP_URL="https://registry.npmjs.org/@embedded-postgres/windows-x64/-/windows-x64-$g.tgz" -DP_SOMA="$(soma "$PG_TGZ")" -DP_MB="$(mb "$PG_TGZ")")
  fi
  makensis -V2 -NOCD ${RAPIDO:+-DRAPIDO} "${LEVE[@]}" -DVERSAO="$VERSAO" -DPASTA="$T/win" -DICONE="$AQUI/pc/icone.ico" -DSAIDA="$SAIDA/Sistema-Disk-$VERSAO-instalador${LEVE:+-leve}.exe" "$AQUI/pc/instalador.nsi"
fi
