// Peças comuns: abre o aplicativo instalado (PC ou Android) e mexe nele de fora, como uma pessoa.
import { execFileSync, spawn } from 'node:child_process';
import { readdirSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
export const [, , tipo, programa, downloads, ...opcoes] = process.argv, pc = tipo === 'pc', FOTOS = process.env.FOTOS || 'fotos', PKG = 'br.com.tampinha.pdv';
export const espera = ms => new Promise(r => setTimeout(r, ms)), adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', timeout: 30000, maxBuffer: 5e7 });
export let n = 0, ws, filho; let id = 0, PORTA = 9332; // uma porta nova a cada abertura
 const pend = new Map(); export const erros = [], recados = [];
export const ok = (t, c) => { if (!c) throw new Error('NÃO: ' + t); n++; console.log('  ok', t); };
mkdirSync(FOTOS, { recursive: true });

export async function ligar() {
  PORTA++;
  if (pc) { filho = spawn(programa, ['--remote-debugging-port=' + PORTA, ...opcoes], { stdio: 'ignore' }); }
  else adb('shell', 'am', 'start', '-W', '-n', PKG + '/.Principal');
  for (let i = 0; ; i++) {
    try {
      if (!pc) { const pid = adb('shell', 'pidof', PKG).trim(); adb('forward', 'tcp:' + PORTA, 'localabstract:webview_devtools_remote_' + pid); }
      const l = await (await fetch(`http://127.0.0.1:${PORTA}/json/list`, { signal: AbortSignal.timeout(4000) })).json(), alvo = l.find(x => x.type === 'page' && /tampinha|appassets/.test(x.url));
      if (alvo) { ws = new WebSocket(alvo.webSocketDebuggerUrl); await new Promise((r, e) => { ws.onopen = r; ws.onerror = () => e(new Error('ws')); }); break; }
    } catch (e) { if (i > 45) { if (process.platform === 'win32') console.log(execFileSync('cmd', ['/c', `netstat -ano | findstr ${PORTA} & tasklist | findstr /i "sistema-disk tampinha postgres"`], { encoding: 'latin1' })); throw e; } }
    if (i > 60) throw new Error('o aplicativo não abriu'); await espera(1000);
  }
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.method === 'Runtime.executionContextsCleared') for (const [i, f] of pend) { pend.delete(i); f({ error: { message: 'a página recarregou' } }); } if (d.id) { pend.get(d.id)?.(d); pend.delete(d.id); } else if (d.method === 'Runtime.consoleAPICalled') recados.push(d.params.type + ': ' + d.params.args.map(a => a.value ?? a.description).join(' ')); else if (d.method === 'Debugger.paused') { console.log('PARADO EM', d.params.callFrames.slice(0, 14).map(f => `${f.functionName || '?'} ${(f.url || '').split('/').pop()}:${f.location.lineNumber}:${f.location.columnNumber}`).join(' < ')); ws.send(JSON.stringify({ id: ++id, method: 'Debugger.resume' })); } else if (d.method === 'Log.entryAdded') recados.push(d.params.entry.level + ': ' + d.params.entry.text + ' ' + (d.params.entry.url || '')); else if (d.method === 'Runtime.exceptionThrown') erros.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); };
  if (process.env.DEPURAR) await cdp('Debugger.enable'); await cdp('Runtime.enable'); await cdp('Log.enable');
  // no simulador a tela inicial do Android às vezes trava e um aviso dela cobre tudo
  if (!pc) adb('shell', 'am force-stop com.google.android.apps.nexuslauncher');
}
export const cdp = (method, params = {}) => new Promise((r, e) => { const i = ++id, t = setTimeout(() => e(new Error('sem resposta: ' + method)), 30000); pend.set(i, d => { clearTimeout(t); d.error ? e(new Error(d.error.message)) : r(d.result); }); ws.send(JSON.stringify({ id: i, method, params })); });
export const js = async x => { const r = await cdp('Runtime.evaluate', { expression: `(async () => (${x}))()`, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'erro na página'); return r.result.value; };
export const ate = async (x, t = 20000) => { for (const fim = Date.now() + t; ;) { const v = await js(x).catch(() => null); if (v) return v; if (Date.now() > fim) throw new Error('esperei e não veio: ' + x.slice(0, 160)); await espera(200); } };
export const texto = (t, ms) => ate(`document.body.innerText.includes(${JSON.stringify(t)})`, ms);
/** Clica no último botão visível que contém o texto (o de cima, se houver janela aberta). */
export const clicar = (t, ms) => ate(`(() => { const d = [...document.querySelectorAll('dialog[open]')].at(-1) || document, b = [...d.querySelectorAll('button,a,[role=button]')].filter(x => !x.disabled && x.offsetParent !== null && ((x.innerText || '') + ' ' + (x.getAttribute('aria-label') || '')).includes(${JSON.stringify(t)})).at(-1); if (!b) return false; b.click(); return true; })()`, ms);
export const foto = async f => { if (pc) writeFileSync(`${FOTOS}/${f}.png`, Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64')); else writeFileSync(`${FOTOS}/${f}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 5e7, timeout: 30000 })); };
export const pin = async v => { for (const k of v) { await js(`[...document.querySelectorAll('.teclado button')].find(b => b.innerText.trim() === '${k}').click()`); await espera(60); } };
export const vai = async r => { await js(`(location.hash = '${r}', 1)`); await espera(500); };
export const baixado = async re => { for (let i = 0; i < 30; i++) { if (pc) { const a = readdirSync(downloads).filter(x => re.test(x)); if (a.length && statSync(downloads + '/' + a[0]).size > 3000) return a[0]; } else { const l = adb('shell', 'ls -l /sdcard/Download').split('\n').find(x => re.test(x) && Number(x.trim().split(/\s+/)[4]) > 3000); if (l) return l.trim(); } await espera(500); } };
export const naFrente = () => adb('shell', 'dumpsys activity activities').match(/topResumedActivity[^\n]*/g)?.join() || '';
export const tela = async re => { for (let i = 0; i < 20; i++) { if (re.test(naFrente())) return true; await espera(500); } return false; };
export const entrar = async () => { await texto('Quem vai usar?', 60000); await clicar('Ana'); await texto('Digite seu PIN'); await pin('246810'); await ate(`!!document.querySelector('main.tela')`, 30000); };
export const vender = async () => { await vai('vender'); await clicar('Todos').catch(() => {}); await ate(`document.querySelectorAll('.produto').length > 3`); };
