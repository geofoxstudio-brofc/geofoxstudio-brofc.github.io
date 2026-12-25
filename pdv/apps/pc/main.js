// Janela do Tampinha no Windows. Os arquivos do aplicativo estão na pasta "app", ao lado deste arquivo.
const { app, BrowserWindow, protocol, session, shell, ipcMain, screen } = require('electron');
const path = require('node:path'), fs = require('node:fs/promises'), { existsSync } = require('node:fs');

const RAIZ = path.join(__dirname, 'app'), CASA = 'app://tampinha';
const TIPOS = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', wasm: 'application/wasm', woff2: 'font/woff2', webmanifest: 'application/manifest+json', sql: 'text/plain; charset=utf-8' };
app.setName('Tampinha');
if (process.env.TAMPINHA_DADOS) app.setPath('userData', process.env.TAMPINHA_DADOS); // usado nos testes
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }]);

let janela;
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (janela) { if (janela.isMinimized()) janela.restore(); janela.focus(); } });
  app.whenReady().then(abrir);
  app.on('window-all-closed', () => app.quit());
}

/** Caminho em Downloads que ainda não existe: "nome (2).xlsx". */
function livre(nome) {
  const { name, ext } = path.parse(path.basename(nome).replace(/[\\/:*?"<>|]/g, '-')), d = app.getPath('downloads');
  let p = path.join(d, name + ext);
  for (let i = 2; existsSync(p); i++) p = path.join(d, `${name} (${i})${ext}`);
  return p;
}
const nossa = e => e.senderFrame?.url.startsWith(CASA + '/');

async function abrir() {
  app.setAppUserModelId('br.com.tampinha.pdv');
  protocol.handle('app', async r => {
    const u = new URL(r.url), p = path.normalize(path.join(RAIZ, decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname)));
    if (u.host !== 'tampinha' || !p.startsWith(RAIZ + path.sep)) return new Response('', { status: 403 });
    try { return new Response(await fs.readFile(p), { headers: { 'Content-Type': TIPOS[path.extname(p).slice(1)] || 'application/octet-stream', 'Cache-Control': 'no-cache' } }); } catch { return new Response('', { status: 404 }); }
  });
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
    width: Math.min(1366, width), height: Math.min(800, height), minWidth: 360, minHeight: 480, show: false, backgroundColor: '#0F3B2E', title: 'Tampinha', icon: path.join(__dirname, 'icone.ico'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, spellcheck: false },
  });
  janela.removeMenu();
  janela.once('ready-to-show', () => { janela.maximize(); janela.show(); });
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
