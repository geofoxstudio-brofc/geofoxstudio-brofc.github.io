#!/bin/bash
# Monta o APK e o instalador do Windows.
# Precisa de: aapt2, zipalign, apksigner, dalvik-exchange, javac, makensis e node com o pacote "resedit".
# Uso: SAIDA=pasta TRABALHO=pasta-nova-vazia CHAVE=chave.jks SENHA=... ANDROID_JAR=android.jar \
#      ELECTRON_WIN=electron-...-win32-x64.zip RESEDIT=pasta/node_modules bash montar.sh apk|exe
set -euo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd); PDV=$(dirname "$AQUI"); T=${TRABALHO:?}
VERSAO=$(sed -n 's/.*android:versionName="\([^"]*\)".*/\1/p' "$AQUI/android/AndroidManifest.xml")
mkdir -p "${SAIDA:?}"; mkdir "$T"; mkdir "$T/app"
(cd "$PDV" && cp -r config.js estilo.css index.html manifest.webmanifest icones js sql vendor "$T/app/")
[ -z "${CONFIG:-}" ] || cp "$CONFIG" "$T/app/config.js" # servidor da loja já dentro do aplicativo; não vai para o repositório
cd "$T"

if [ "$1" = apk ]; then
  mkdir comp classes assets; cp -r app assets/app
  aapt2 compile --dir "$AQUI/android/res" -o comp/res.zip
  aapt2 link -o base.apk -I "$ANDROID_JAR" --manifest "$AQUI/android/AndroidManifest.xml" -A assets --auto-add-overlay comp/res.zip
  mkdir moldes; javac -nowarn -Xlint:-options --release 8 -d moldes "$AQUI/android/moldes/android/webkit/RenderProcessGoneDetail.java"
  javac -nowarn -Xlint:-options --release 8 -encoding UTF-8 -cp "$ANDROID_JAR:moldes" -d classes "$AQUI/android/src/br/com/tampinha/pdv/Principal.java"
  dalvik-exchange --dex --min-sdk-version=26 --output=classes.dex classes
  zip -qj base.apk classes.dex; zipalign -f 4 base.apk pronto.apk
  apksigner sign --ks "$CHAVE" --ks-pass env:SENHA --v4-signing-enabled false --out "$SAIDA/Tampinha-$VERSAO.apk" pronto.apk
else
  mkdir win; (cd win && unzip -q "$ELECTRON_WIN" -x 'locales/*' 'resources/default_app.asar' && unzip -q "$ELECTRON_WIN" locales/pt-BR.pak locales/en-US.pak)
  mv win/electron.exe win/Tampinha.exe
  mkdir -p win/resources/app; cp "$AQUI"/pc/{main.js,preload.js,icone.ico} win/resources/app/; mv app win/resources/app/app
  echo "{\"name\":\"tampinha\",\"productName\":\"Tampinha\",\"version\":\"$VERSAO\",\"main\":\"main.js\"}" > win/resources/app/package.json
  NODE_PATH="$RESEDIT" node "$AQUI/pc/marca.cjs" win/Tampinha.exe "$AQUI/pc/icone.ico" "$VERSAO"
  makensis -V2 -NOCD -DVERSAO="$VERSAO" -DPASTA="$T/win" -DICONE="$AQUI/pc/icone.ico" -DSAIDA="$SAIDA/Tampinha-$VERSAO-instalador.exe" "$AQUI/pc/instalador.nsi"
fi
