// Janela do Sistema-Disk no Windows. Os arquivos do aplicativo estão na pasta "app", ao lado deste arquivo.
const { app, BrowserWindow, protocol, session, shell, ipcMain, screen, Tray, Menu, powerSaveBlocker } = require('electron');
const path = require('node:path'), fs = require('node:fs/promises'), { existsSync, readFileSync, writeFileSync } = require('node:fs'), { execFile, spawn } = require('node:child_process');
const { Loja } = require('./servidor.js'), { procurar, Cliente } = require('./rede.js');

const RAIZ = path.join(__dirname, 'app'), CASA = 'app://tampinha';
const TIPOS = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', wasm: 'application/wasm', woff2: 'font/woff2', webmanifest: 'application/manifest+json', sql: 'text/plain; charset=utf-8' };
app.setName('Sistema-Disk');
// Até a versão 1.1 o programa se chamava Tampinha. Quem já usava continua com a loja na mesma pasta: mudar o banco de lugar seria um risco à toa.
const ANTES = path.join(app.getPath('appData'), 'Tampinha');
if (process.env.TAMPINHA_DADOS) app.setPath('userData', process.env.TAMPINHA_DADOS); // usado nos testes
else if (existsSync(ANTES) && !existsSync(path.join(app.getPath('userData'), 'rede.json'))) app.setPath('userData', ANTES);
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }]);

let janela, bandeja, saindo = false;
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', (_, args) => { if (args.includes('--desligar')) return app.quit(); mostrar(); });
  if (process.argv.includes('--desligar')) app.quit(); // não havia nada aberto
  else app.whenReady().then(abrir);
  app.on('window-all-closed', () => app.quit());
  // Antes de sair, o banco fecha direito. Se faltar luz e não der tempo, ele se recupera sozinho na próxima vez.
  app.on('before-quit', e => { if (saindo === 'pronto') return; e.preventDefault(); if (saindo) return; saindo = true; janela?.hide(); const fim = () => { saindo = 'pronto'; app.quit(); }; Promise.race([desligarLoja(), new Promise(r => setTimeout(r, 70000))]).then(fim, fim); });
}
const mostrar = () => { if (!janela) return; if (janela.isMinimized()) janela.restore(); janela.show(); janela.focus(); };

// ---------- a loja: ou este PC é o servidor dela, ou fala com o PC que é
const REDE = path.join(app.getPath('userData'), 'rede.json'), PG = process.env.TAMPINHA_PG || path.join(__dirname, 'pg');
let rede = {}, loja = null, pronta = null, falha = null, acordado;
try { rede = JSON.parse(readFileSync(REDE, 'utf8')); } catch { /* primeira vez */ }
const lembrar = x => { rede = { ...rede, ...x }; writeFileSync(REDE, JSON.stringify(rede)); };
const cliente = new Cliente(rede.destino, d => lembrar({ papel: 'cliente', destino: d }));
const recado = m => fs.appendFile(path.join(app.getPath('userData'), 'loja.log'), new Date().toISOString() + ' ' + m + '\n').catch(() => {});
function ligarLoja() {
  return (pronta ||= (async () => {
    falha = null;
    const docs = app.getPath('documents'), pasta = process.env.TAMPINHA_COPIAS || path.join(docs, existsSync(path.join(docs, 'Tampinha - cópias')) ? 'Tampinha - cópias' : 'Sistema-Disk - cópias');
    loja = new Loja({ pasta: path.join(app.getPath('userData'), 'loja'), pg: PG, sql: path.join(RAIZ, 'sql', 'instalar.sql'), copias: pasta, diga: recado });
    try { await loja.ligar(); } catch (e) { recado(e.stack || e.message); falha = e.message; await loja.desligar().catch(() => {}); loja = null; pronta = null; throw e; }
    if (loja.instalada) assumir();
    return loja;
  })());
}
async function desligarLoja() { if (!pronta) return; const l = await pronta.catch(() => null); pronta = null; await l?.desligar(); loja = null; }
/** A loja mora neste PC: fechar a janela não desliga os celulares, o PC não dorme e o Sistema-Disk abre junto com o Windows. */
function assumir() {
  if (rede.papel !== 'servidor') lembrar({ papel: 'servidor' });
  if (acordado === undefined) acordado = powerSaveBlocker.start('prevent-app-suspension');
  if (process.platform === 'win32' && app.isPackaged && !process.env.TAMPINHA_DADOS) app.setLoginItemSettings({ name: 'Sistema-Disk', openAtLogin: true, args: ['--escondido'] });
  if (bandeja) return;
  try {
    bandeja = new Tray(process.platform === 'win32' ? path.join(__dirname, 'icone.ico') : path.join(RAIZ, 'icones', 'icone-192.png')); bandeja.setToolTip('Sistema-Disk: ligado para os celulares');
    bandeja.setContextMenu(Menu.buildFromTemplate([{ label: 'Abrir o Sistema-Disk', click: mostrar }, { type: 'separator' }, { label: 'Desligar (os celulares ficam sem o PC)', click: () => app.quit() }])); bandeja.on('click', mostrar);
  } catch (e) { recado('bandeja: ' + e.message); }
}
const netsh = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'netsh.exe');
const EU = new RegExp(process.execPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[^\x20-\x7e]/g, '.{1,2}'), 'i'); // o netsh escreve os acentos de outro jeito
const liberado = () => new Promise(r => { if (process.platform !== 'win32') return r(true); execFile(netsh, ['advfirewall', 'firewall', 'show', 'rule', 'name=Sistema-Disk', 'verbose'], { windowsHide: true, encoding: 'latin1' }, (e, t) => r(!e && EU.test(t))); });
const LOJA = {
  estado: async () => ({ papel: rede.papel || null, instalada: !!loja?.instalada, erro: falha, liberado: rede.papel === 'servidor' ? await liberado() : null, copia: loja && { pasta: loja.copias, ultima: loja.ultimaCopia, falha: loja.falhaCopia } }),
  procurar: async () => (await procurar()).filter(x => x.digital !== loja?.digital),
  apontar: async d => { if (loja) await desligarLoja(); cliente.apontar(d); },
  criar: async () => { try { const l = await ligarLoja(); cliente.d = null; return { instalada: l.instalada, codigo: l.instalada ? null : await l.codigoInstalar() }; } catch (e) { return { erro: e.message }; } },
  restaurar: async (texto, pin, aparelho) => { const l = await ligarLoja(), r = await l.restaurar(String(texto), String(pin), String(aparelho)); if (r.status === 200) assumir(); return r; },
  pedir: async (fn, corpo, limite) => {
    if (!pronta) return cliente.d ? cliente.pedir(String(fn), corpo, Math.min(+limite || 15000, 120000)) : { status: 0, texto: '' };
    const l = await Promise.race([pronta.catch(() => null), new Promise(r => setTimeout(r, +limite || 15000))]); if (!l) return { status: 0, texto: '' };
    const r = await l.chamar(String(fn), corpo); if (fn === 'pdv_instalar' && r.status === 200) assumir(); return r;
  },
  endereco: async () => loja?.endereco() || (cliente.d && { ips: cliente.d.ips || [cliente.d.ip], porta: cliente.d.porta, digital: cliente.d.digital }),
  abrirCopias: async () => { if (loja) { await fs.mkdir(loja.copias, { recursive: true }); shell.openPath(loja.copias); } },
  /** Pede ao Windows (tela azul do "Sim") para deixar os celulares do Wi-Fi falarem com este PC. */
  liberar: async () => { const regra = `advfirewall firewall add rule name="Sistema-Disk" dir=in action=allow program="${process.execPath}" profile=any remoteip=localsubnet`; await new Promise(r => { const p = spawn('powershell.exe', ['-NoProfile', '-Command', `Start-Process -Verb RunAs -WindowStyle Hidden -Wait -FilePath '${netsh}' -ArgumentList '${regra.replace(/'/g, "''")}'`], { windowsHide: true, stdio: 'ignore' }); p.on('exit', r); p.on('error', r); }); return liberado(); },
};

/** Caminho em Downloads que ainda não existe: "nome (2).xlsx". */
function livre(nome) {
  const { name, ext } = path.parse(path.basename(nome).replace(/[\\/:*?"<>|]/g, '-')), d = app.getPath('downloads');
  let p = path.join(d, name + ext);
  for (let i = 2; existsSync(p); i++) p = path.join(d, `${name} (${i})${ext}`);
  return p;
}
const nossa = e => e.senderFrame?.url.startsWith(CASA + '/');

async function abrir() {
  app.setAppUserModelId('SistemaDisk.PDV');
  protocol.handle('app', async r => {
    const u = new URL(r.url), p = path.normalize(path.join(RAIZ, decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname)));
    if (u.host !== 'tampinha' || !p.startsWith(RAIZ + path.sep)) return new Response('', { status: 403 });
    try { return new Response(await fs.readFile(p), { headers: { 'Content-Type': TIPOS[path.extname(p).slice(1)] || 'application/octet-stream', 'Cache-Control': 'no-cache' } }); } catch { return new Response('', { status: 404 }); }
  });
  for (const [k, f] of Object.entries(LOJA)) ipcMain.handle('loja-' + k, (e, ...a) => (nossa(e) ? f(...a) : null));
  if (rede.papel === 'servidor') ligarLoja().catch(() => {});
  session.defaultSession.setSpellCheckerEnabled(false); if (process.platform !== 'darwin') session.defaultSession.setSpellCheckerLanguages([]);
  const s = session.defaultSession, pode = (p, origem) => String(origem || '').startsWith(CASA) && ['media', 'clipboard-sanitized-write', 'fullscreen'].includes(p);
  s.setPermissionRequestHandler((w, p, ok) => ok(pode(p, w.getURL())));
  s.setPermissionCheckHandler((w, p, origem) => pode(p, origem));
  s.on('will-download', (_, item) => item.setSavePath(livre(item.getFilename())));
  ipcMain.on('abrir', (e, url) => { if (nossa(e) && /^https:\/\//.test(url)) shell.openExternal(url); });
  ipcMain.handle('salvar', async (e, nome, dados) => { if (!nossa(e)) return null; try { const p = livre(nome); await fs.writeFile(p, dados); return path.basename(p); } catch { return null; } });
  ipcMain.on('pdf', async (e, nome) => {
    if (!nossa(e)) return;
    try {
      const p = livre(nome);
      await fs.writeFile(p, await e.sender.printToPDF({ preferCSSPageSize: true, printBackground: true }));
      e.sender.send('pdf-pronto', path.basename(p));
      if (!process.env.TAMPINHA_DADOS) shell.openPath(p);
    } catch { e.sender.send('pdf-pronto', null); }
  });

  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  janela = new BrowserWindow({
    width: Math.min(1366, width), height: Math.min(800, height), minWidth: 360, minHeight: 480, show: false, backgroundColor: '#FFFFFF', title: 'Sistema-Disk', icon: path.join(__dirname, 'icone.ico'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, spellcheck: false },
  });
  janela.removeMenu();
  // Aberto junto com o Windows: fica só no cantinho, ao lado do relógio, até alguém clicar.
  if (!process.argv.includes('--escondido')) janela.once('ready-to-show', () => { janela.maximize(); janela.show(); });
  janela.on('close', e => { if (saindo || rede.papel !== 'servidor' || !bandeja) return; e.preventDefault(); janela.hide(); if (!rede.avisado) { lembrar({ avisado: true }); bandeja.displayBalloon?.({ title: 'O Sistema-Disk continua ligado', content: 'Os celulares seguem funcionando. Para abrir de novo, use o ícone da área de trabalho ou o do lado do relógio.' }); } });
  const w = janela.webContents;
  w.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  w.on('will-navigate', (e, url) => { if (!url.startsWith(CASA + '/')) e.preventDefault(); });
  // Se a parte visual cair, abre de novo: a venda em andamento está guardada no PC.
  w.on('render-process-gone', (_, d) => { if (d.reason !== 'clean-exit') w.reload(); });
  w.on('before-input-event', (e, k) => {
    if (k.type !== 'keyDown') return;
    if (k.key === 'F11') { janela.setFullScreen(!janela.isFullScreen()); e.preventDefault(); }
    else if (k.control && ['+', '=', '-', '0'].includes(k.key)) { w.setZoomLevel(k.key === '0' ? 0 : Math.max(-3, Math.min(4, w.getZoomLevel() + (k.key === '-' ? -0.5 : 0.5)))); e.preventDefault(); }
  });
  await janela.loadURL(CASA + '/');
}
