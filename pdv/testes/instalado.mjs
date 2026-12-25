// Usa o aplicativo já instalado (o .exe no Windows ou o APK no Android), no modo demonstração.
// Uso: node instalado.mjs pc "C:\...\Tampinha.exe" pasta-downloads [opções do programa]   |   node instalado.mjs android
import { execFileSync, spawn } from 'node:child_process';
import { readdirSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
const [, , tipo, programa, downloads, ...opcoes] = process.argv, pc = tipo === 'pc', PORTA = 9333, FOTOS = process.env.FOTOS || 'fotos', PKG = 'br.com.tampinha.pdv';
const espera = ms => new Promise(r => setTimeout(r, ms)), adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', timeout: 30000, maxBuffer: 5e7 });
let n = 0, ws, filho, id = 0; const pend = new Map(), erros = [], recados = [];
const ok = (t, c) => { if (!c) throw new Error('NÃO: ' + t); n++; console.log('  ok', t); };
mkdirSync(FOTOS, { recursive: true });

async function ligar() {
  if (pc) { filho = spawn(programa, ['--remote-debugging-port=' + PORTA, ...opcoes], { stdio: 'ignore' }); }
  else adb('shell', 'am', 'start', '-W', '-n', PKG + '/.Principal');
  for (let i = 0; ; i++) {
    try {
      if (!pc) { const pid = adb('shell', 'pidof', PKG).trim(); adb('forward', 'tcp:' + PORTA, 'localabstract:webview_devtools_remote_' + pid); }
      const l = await (await fetch(`http://127.0.0.1:${PORTA}/json/list`, { signal: AbortSignal.timeout(4000) })).json(), alvo = l.find(x => x.type === 'page' && /tampinha|appassets/.test(x.url));
      if (alvo) { ws = new WebSocket(alvo.webSocketDebuggerUrl); await new Promise((r, e) => { ws.onopen = r; ws.onerror = () => e(new Error('ws')); }); break; }
    } catch (e) { if (i > 60) throw e; }
    if (i > 60) throw new Error('o aplicativo não abriu'); await espera(1000);
  }
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.method === 'Runtime.executionContextsCleared') for (const [i, f] of pend) { pend.delete(i); f({ error: { message: 'a página recarregou' } }); } if (d.id) { pend.get(d.id)?.(d); pend.delete(d.id); } else if (d.method === 'Runtime.consoleAPICalled') recados.push(d.params.type + ': ' + d.params.args.map(a => a.value ?? a.description).join(' ')); else if (d.method === 'Debugger.paused') { console.log('PARADO EM', d.params.callFrames.slice(0, 14).map(f => `${f.functionName || '?'} ${(f.url || '').split('/').pop()}:${f.location.lineNumber}:${f.location.columnNumber}`).join(' < ')); ws.send(JSON.stringify({ id: ++id, method: 'Debugger.resume' })); } else if (d.method === 'Log.entryAdded') recados.push(d.params.entry.level + ': ' + d.params.entry.text + ' ' + (d.params.entry.url || '')); else if (d.method === 'Runtime.exceptionThrown') erros.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); };
  if (process.env.DEPURAR) await cdp('Debugger.enable'); await cdp('Runtime.enable'); await cdp('Log.enable');
}
const cdp = (method, params = {}) => new Promise((r, e) => { const i = ++id, t = setTimeout(() => e(new Error('sem resposta: ' + method)), 30000); pend.set(i, d => { clearTimeout(t); d.error ? e(new Error(d.error.message)) : r(d.result); }); ws.send(JSON.stringify({ id: i, method, params })); });
const js = async x => { const r = await cdp('Runtime.evaluate', { expression: `(async () => (${x}))()`, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'erro na página'); return r.result.value; };
const ate = async (x, t = 20000) => { for (const fim = Date.now() + t; ;) { const v = await js(x).catch(() => null); if (v) return v; if (Date.now() > fim) throw new Error('esperei e não veio: ' + x.slice(0, 160)); await espera(200); } };
const texto = (t, ms) => ate(`document.body.innerText.includes(${JSON.stringify(t)})`, ms);
/** Clica no último botão visível que contém o texto (o de cima, se houver janela aberta). */
const clicar = (t, ms) => ate(`(() => { const d = [...document.querySelectorAll('dialog[open]')].at(-1) || document, b = [...d.querySelectorAll('button,a,[role=button]')].filter(x => !x.disabled && x.offsetParent !== null && ((x.innerText || '') + ' ' + (x.getAttribute('aria-label') || '')).includes(${JSON.stringify(t)})).at(-1); if (!b) return false; b.click(); return true; })()`, ms);
const foto = async f => { if (pc) writeFileSync(`${FOTOS}/${f}.png`, Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64')); else writeFileSync(`${FOTOS}/${f}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 5e7, timeout: 30000 })); };
const pin = async v => { for (const k of v) { await js(`[...document.querySelectorAll('.teclado button')].find(b => b.innerText.trim() === '${k}').click()`); await espera(60); } };
const vai = async r => { await js(`(location.hash = '${r}', 1)`); await espera(500); };
const baixado = async re => { for (let i = 0; i < 30; i++) { if (pc) { const a = readdirSync(downloads).filter(x => re.test(x)); if (a.length && statSync(downloads + '/' + a[0]).size > 3000) return a[0]; } else { const l = adb('shell', 'ls -l /sdcard/Download').split('\n').find(x => re.test(x) && Number(x.trim().split(/\s+/)[4]) > 3000); if (l) return l.trim(); } await espera(500); } };
const naFrente = () => adb('shell', 'dumpsys activity activities').match(/topResumedActivity[^\n]*/g)?.join() || '';
const tela = async re => { for (let i = 0; i < 20; i++) { if (re.test(naFrente())) return true; await espera(500); } return false; };
const entrar = async () => { await texto('Quem vai usar?', 60000); await clicar('Ana'); await texto('Digite seu PIN'); await pin('123456'); await ate(`!!document.querySelector('main.tela')`, 30000); };
const vender = async () => { await vai('vender'); await clicar('Todos').catch(() => {}); await ate(`document.querySelectorAll('.produto').length > 3`); };

try {
  const t0 = Date.now(); await ligar(); await texto('Ver a demonstração', 40000); ok(`abre a primeira tela (${((Date.now() - t0) / 1000).toFixed(1)} s)`, true); console.log('     ', await js('navigator.userAgent')); await foto('1-abertura');
  await clicar('Ver a demonstração'); await entrar(); ok('demonstração pronta, entra com PIN', true); await espera(800); await foto('2-inicio');
  await vender(); await js(`document.querySelectorAll('.produto')[0].click()`); await espera(300); if (await js(`!!document.querySelector('dialog[open]')`)) await js(`(document.querySelector('dialog[open] .produto, dialog[open] li button') || document.querySelector('dialog[open] button')).click()`); await espera(300); await foto('3-vender');
  if (await js(`!!document.querySelector('.barra-carrinho')`)) await clicar('Ver venda'); await clicar('Concluir'); await texto('Conte o dinheiro'); await js(`document.querySelector('dialog[open] input:not([type=checkbox])').focus()`); await cdp('Input.insertText', { text: '10000' }); await clicar('Abrir caixa'); await ate(`!document.body.innerText.includes('Conte o dinheiro')`); ok('abre o caixa', true); await clicar('Concluir'); await clicar('Pix'); await espera(300); await foto('4-pagamento'); await clicar('Concluir venda'); await texto('Venda concluída'); ok('faz uma venda', true); await foto('5-recibo'); await clicar('Nova venda');
  await vai('relatorios'); await clicar('Excel'); await texto('Salvo na pasta Downloads', 30000); const x = await baixado(/relatorio .*\.xlsx/); console.log('     ', x); ok('Excel na pasta Downloads', x);
  await clicar('PDF');
  if (pc) { const p = await baixado(/relatorio .*\.pdf/); console.log('     ', p); ok('PDF na pasta Downloads', p); } else { ok('PDF abre a tela de impressão do Android', await tela(/printspooler/i)); await espera(2500); await foto('6-imprimir'); for (let i = 0; i < 6 && !(/Principal/.test(naFrente())); i++) { adb('shell', 'input', 'keyevent', '4'); await espera(3000); } ok('volta da impressão', await tela(/Principal/)); }
  if (!pc) {
    await js(`(TampinhaApp.compartilhar('Recibo de teste'), 1)`); ok('recibo abre o compartilhar', await tela(/Chooser|Resolver/i)); await foto('7-compartilhar'); adb('shell', 'input', 'keyevent', '4'); await tela(/Principal/); await espera(500);
    await vender(); await js(`document.querySelectorAll('.produto')[1].click()`); await espera(300); await clicar('Ver venda'); await ate(`!!document.querySelector('dialog[open]')`); await foto('7b-carrinho'); adb('shell', 'input', 'keyevent', '4'); await ate(`!document.querySelector('dialog[open]')`); ok('Voltar fecha a janela', true);
    await vai('ajustes'); await clicar('Aparelhos'); await texto('Só aparelhos conectados'); adb('shell', 'input', 'keyevent', '4'); await texto('Registro de atividades'); ok('Voltar sai da subtela', await js(`location.hash === '#ajustes'`)); adb('shell', 'input', 'keyevent', '4'); await ate(`location.hash.includes('inicio')`); ok('Voltar leva ao início', true); ok('sem sair do aplicativo', await tela(/Principal/));
    // teclado do celular não pode cobrir o campo
    await vai('produtos'); const alto = await js('innerHeight'); await clicar('Novo'); await ate(`!!document.querySelector('dialog[open] input')`); const c = await js(`(() => { const i = document.querySelector('dialog[open] input:not([type=checkbox]):not([type=file])'), r = i.getBoundingClientRect(); return { x: (r.x + r.width / 2) * devicePixelRatio, y: (r.y + r.height / 2) * devicePixelRatio }; })()`); const topo = await js('(screen.height - innerHeight) * devicePixelRatio / 2'); adb('shell', 'input', 'tap', String(Math.round(c.x)), String(Math.round(c.y + topo))); await espera(2500); await foto('8-teclado'); console.log('      altura', alto, '->', await js('innerHeight')); adb('shell', 'input', 'keyevent', '4'); await espera(700); await js(`(document.querySelector('dialog[open]')?.dispatchEvent(new Event('cancel', { cancelable: true })), 1)`); await espera(500);
    // câmera: o Android pede a permissão, a pessoa aceita, a imagem aparece
    await vender(); await js(`document.querySelector('[aria-label*="mera"], [title*="mera"]').click()`); await espera(2500); await foto('9-permissao'); adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml'); const ui = adb('shell', 'cat', '/sdcard/ui.xml'), m = ui.match(/permission_allow_foreground_only_button"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/) || ui.match(/permission_allow_button"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
    ok('Android pergunta da câmera', m); adb('shell', 'input', 'tap', String((+m[1] + +m[3]) / 2 | 0), String((+m[2] + +m[4]) / 2 | 0)); await ate(`document.querySelector('dialog[open] video')?.videoWidth > 0`, 30000); await espera(1500); await foto('10-camera'); ok('câmera funciona dentro do aplicativo', true); adb('shell', 'input', 'keyevent', '4'); await espera(700);
    adb('shell', `am start -W -a android.intent.action.VIEW -d 'tampinha://loja/#conectar=abc'`); await texto('Quem vai usar?', 60000); ok('link de conexão com o aplicativo aberto', await js(`!location.hash.includes('conectar')`)); await entrar();
  }
  // fechamento forçado no meio de uma venda
  await vender(); await js(`document.querySelectorAll('.produto')[0].click()`); await espera(300); if (await js(`!!document.querySelector('dialog[open]')`)) await js(`(document.querySelector('dialog[open] .produto, dialog[open] li button') || document.querySelector('dialog[open] button')).click()`); await espera(900);
  ws.close(); if (pc) { if (process.platform === 'win32') try { execFileSync('taskkill', ['/F', '/IM', 'Tampinha.exe'], { stdio: 'ignore' }); } catch { /* parte dele já tinha fechado junto */ } else filho.kill('SIGKILL'); } else adb('shell', 'am', 'force-stop', PKG); await espera(2500);
  await ligar(); await entrar(); await texto('Venda em andamento recuperada'); ok('fechado à força: a venda continua lá', true); await foto('11-recuperada');
  ok('nenhum erro na página: ' + erros.join(' | '), !erros.length); console.log(`Aplicativo instalado (${tipo}): ${n} verificações OK`);
} catch (e) { console.log('FALHOU', e.message, erros.join(' | ')); await foto('falha').catch(() => {}); process.exitCode = 1;
  if (process.env.DEPURAR) for (let i = 0; i < 4; i++) { ws.send(JSON.stringify({ id: ++id, method: 'Debugger.pause' })); await espera(1500); }
  if (!pc) console.log(adb('shell', 'top -b -n1 -m 9; free -m; dumpsys activity exit-info ' + PKG + ' | head -30'));
  if (!pc) try { adb('root'); await espera(3000); console.log(adb('shell', `for p in $(pgrep -f sandboxed_process; pidof ${PKG}); do echo PROCESSO $p $(cat /proc/$p/cmdline | tr '\\0' ' ' | cut -c1-70); grep -E 'State|Threads' /proc/$p/status; cat /proc/$p/cgroup; for g in $(find /sys/fs/cgroup -name pid_$p); do echo congelado $(cat $g/cgroup.freeze) $(grep frozen $g/cgroup.events); done; for t in /proc/$p/task/*; do echo $(cat $t/comm): $(cat $t/wchan); done | sort | uniq -c | sort -rn | head -12; head -8 /proc/$p/stack; done; echo CONGELADOS; dumpsys activity processes | grep -iE 'freez|frozen' | head -20; logcat -d -b all | grep -iE 'am_freeze|am_unfreeze|freezing|sandboxed_process' | tail -25`)); } catch (x) { console.log(x.message.slice(0, 200)); }
  console.log('RECADOS', recados.slice(-15).join('\n  '));
  console.log('PÁGINA', await js(`JSON.stringify({ url: location.href, pronto: document.readyState, altura: innerHeight, texto: document.body.innerText.slice(0, 300), html: document.body.innerHTML.slice(0, 300), arquivos: performance.getEntriesByType('resource').map(r => r.name.split('/').slice(3).join('/') + ' ' + r.responseStatus + ' ' + Math.round(r.duration)) })`).catch(x => x.message));
  if (!pc) console.log(adb('shell', "logcat -d | grep -iE 'chromium|tampinha|AndroidRuntime|ANR in' | tail -50"));
}
try { ws?.close(); if (pc) filho?.kill(); } catch { /* já fechou */ }
setTimeout(() => process.exit(), 1500);
