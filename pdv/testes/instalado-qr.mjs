// Android, num Wi-Fi que não deixa achar o PC: conecta pelo QR Code lido pela câmera do aplicativo e pelo link aberto de fora.
// A câmera do simulador filma uma foto do QR Code (opções do WebView, só valem em Android de teste). Precisa do ImageMagick.
// Uso: SERVIR="pasta-dos-dados pasta-do-postgres" node instalado-qr.mjs android
import { execFileSync, spawn } from 'node:child_process';
import { writeFileSync, readFileSync } from 'node:fs';
import qr from '../vendor/qr.js';
import { PKG, espera, adb, n, ws, erros, recados, ok, ligar, js, ate, texto, clicar, foto, pin, vai } from './janela.mjs';
const pega = async c => (await fetch('http://127.0.0.1:54399' + c)).text(), entrar = async () => { await texto('Quem vai usar', 60000); await clicar('Ana'); await texto('Digite seu PIN'); await pin('246810'); await ate(`!!document.querySelector('main.tela')`, 30000); };
const filmar = link => {
  const q = qr(0, 'M'); q.addData(link); q.make(); const k = q.getModuleCount(), m = 10, l = (k + 8) * m, b = Buffer.alloc(l * l, 255); for (let y = 0; y < l; y++) for (let x = 0; x < l; x++) { const i = Math.floor(y / m) - 4, j = Math.floor(x / m) - 4; if (i >= 0 && j >= 0 && i < k && j < k && q.isDark(i, j)) b[y * l + x] = 25; }
  writeFileSync('qr.pgm', Buffer.concat([Buffer.from(`P5 ${l} ${l} 255\n`), b])); execFileSync('convert', ['qr.pgm', '-colorspace', 'sRGB', '-type', 'TrueColor', '-background', '#777', '-rotate', '4', '-resize', '620x620', '-gravity', 'center', '-extent', '1280x720', '-blur', '0x0.6', '-sampling-factor', '4:2:0', '-quality', '85', 'qr.jpg']); const f = readFileSync('qr.jpg'); writeFileSync('qr.mjpeg', Buffer.concat([f, f, f, f]));
  adb('push', 'qr.mjpeg', '/data/local/tmp/qr.mjpeg'); const casa = '/data/data/' + PKG; adb('shell', `mkdir -p ${casa}/files && cp /data/local/tmp/qr.mjpeg ${casa}/files/qr.mjpeg && chown $(stat -c %u:%g ${casa}) ${casa}/files ${casa}/files/qr.mjpeg && restorecon -R ${casa}/files`);
};
let servidor;
try {
  adb('root'); await espera(4000); adb('wait-for-device'); adb('shell', `echo '_ --use-fake-device-for-media-stream --use-file-for-fake-video-capture=/data/data/${PKG}/files/qr.mjpeg' > /data/local/tmp/webview-command-line; chmod 644 /data/local/tmp/webview-command-line; pm grant ${PKG} android.permission.CAMERA`);
  servidor = spawn('node', ['pdv/testes/servir.cjs', ...process.env.SERVIR.split(' ')], { stdio: ['ignore', 'pipe', 'inherit'], detached: true, env: { ...process.env, MUDO: '1' } }); await new Promise((r, e) => { servidor.stdout.on('data', d => String(d).includes('PRONTO') && r()); servidor.on('exit', c => e(new Error('servidor saiu ' + c))); });
  await ligar(); await texto('Não achei o PC da loja', 40000); ok('o Wi-Fi não deixa achar: oferece o QR Code', await js(`document.body.innerText.includes('Escanear QR Code')`)); await foto('q1-nada');
  filmar(await pega('/convite')); await clicar('Escanear QR Code'); await ate(`document.querySelector('dialog[open] video')?.videoWidth > 0`, 20000).then(() => foto('q2-camera')).catch(() => {}); await texto('Quem vai usar', 45000); ok('câmera do aplicativo lê o QR Code e conecta', true); await foto('q3-conectou'); await entrar();
  await vai('produtos'); await texto('Coxinha'); ok('produtos da loja no celular', true); const a = await js(`TampinhaApp.destino()`); console.log('     ', a);
  // aplicativo limpo: o link vem da câmera do próprio Android
  ws.close(); adb('shell', 'pm', 'clear', PKG); await espera(1500); const link = await pega('/convite'); adb('shell', `am start -W -a android.intent.action.VIEW -d '${link}'`); await ligar(); await entrar(); ok('link do QR Code aberto de fora também conecta', true); await foto('q4-link');
  ok('nenhum erro na página: ' + erros.join(' | '), !erros.length); console.log(`QR Code no aplicativo instalado: ${n} verificações OK`);
} catch (e) {
  console.log('FALHOU', e.message, erros.join(' | ')); process.exitCode = 1; await foto('falha').catch(() => {}); console.log('RECADOS', recados.slice(-12).join('\n  ')); console.log('PÁGINA', await js('document.body.innerText.slice(0, 500)').catch(x => x.message)); console.log(adb('shell', "logcat -d | grep -iE 'chromium|cr_|tampinha|AndroidRuntime' | tail -50"));
}
try { ws?.close(); if (servidor) execFileSync('bash', ['-c', `kill -9 ${servidor.pid}; pkill -9 -x postgres || true`]); } catch { /* já fechou */ }
setTimeout(() => process.exit(), 1500);
