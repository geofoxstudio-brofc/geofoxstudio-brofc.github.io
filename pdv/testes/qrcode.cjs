// Celular que não acha o PC sozinho: a câmera lê o QR Code da tela do PC de verdade e conecta.
// O PC é o programa real. O celular é a página real num navegador, com uma ponte igual à do APK e a câmera filmando a foto da tela do PC.
// Uso: ELETRON=.../electron PROGRAMA=pasta-do-programa PASTA=pasta-nova TAMPINHA_PG=pasta-do-postgres node qrcode.cjs
const { _electron, chromium, devices } = require('playwright'), { execFileSync } = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const { ELETRON, PROGRAMA, PASTA } = process.env, { Cliente } = require(PROGRAMA + '/rede.js'), espera = ms => new Promise(r => setTimeout(r, ms)), erros = [], abertos = [];
let n = 0, a, eA; const ok = (t, x) => { if (!x) throw new Error('NÃO: ' + t); n++; console.log('  ok', t); };
const ate = async (t, f, ms = 20000) => { for (const fim = Date.now() + ms; Date.now() < fim; await espera(150)) if (await f().catch(() => false)) return ok(t, true); ok(t, false); };
const bt = (p, x) => p.getByRole('button', { name: x }), pin = async (p, v) => { await p.getByText('Digite seu PIN').waitFor(); for (const k of v) await p.locator('.teclado button', { hasText: k }).click(); await p.locator('main.tela').waitFor(); };
const no = (p, f) => p.evaluate(`(async () => { const s = await import('./js/sessao.js'), b = await import('./js/base.js'); return (${f})(b.E, s); })()`);
const estoque = p => no(p, 'E => [...E.produtos.values()].find(p => p.nome === "Coxinha")?.estoque'), fila = p => no(p, 'E => E.fila.length');

async function pc(nome, porta) {
  const D = path.join(PASTA, nome); fs.mkdirSync(D, { recursive: true });
  const e = await _electron.launch({ executablePath: ELETRON, args: ['--no-sandbox', PROGRAMA], env: { ...process.env, TAMPINHA_DADOS: D, TAMPINHA_COPIAS: D + '/copias', TAMPINHA_PORTA: String(porta) } }); abertos.push(e);
  const p = await e.firstWindow(); p.setDefaultTimeout(15000); p.on('pageerror', x => erros.push(nome + ': ' + x.message)); await p.setViewportSize({ width: 1366, height: 768 }).catch(() => {}); return [e, p];
}
const criar = async (p, loja) => { await p.getByText('Criar a loja').waitFor({ timeout: 60000 }); await p.getByLabel('Nome da loja').fill(loja); await p.getByLabel('Seu nome').fill('Ana'); await p.getByLabel('PIN de 6 números').fill('246810'); await p.getByLabel('Repita o PIN').fill('246810'); await bt(p, 'Criar loja').click(); await bt(p, 'Já guardei').click(); await pin(p, '246810'); };
const abreQr = async p => { await p.getByRole('link', { name: 'Conectar dispositivos' }).click(); await p.locator('.qr:not(.indo) svg').waitFor(); };
const desenho = p => p.locator('.qr [role=img] > svg').evaluate(x => x.outerHTML);

const PONTE = `(() => { const R = {}, manda = (id, ...a) => ponte(...a).then(t => { R[id] = t; tampinhaResposta(id); }); let destino = localStorage.destino || 'null';
  window.TampinhaApp = { resposta: id => { const t = R[id]; delete R[id]; return t; }, pedir: (id, ...a) => { manda(id, 'pedir', ...a); }, procurar: id => { manda(id, 'procurar'); }, apontar: j => { const d = JSON.parse(j); localStorage.destino = destino = JSON.stringify({ ip: d.ips[0], ...d }); ponte('apontar', j); }, destino: () => destino, salvarInicio() {}, salvarParte() {}, salvarFim: () => true, limparCopias() {} }; })()`;
let casa;
/** nome: um celular. O filme da câmera dele é trocado por filmar(). */
async function celular(nome) {
  const filme = path.join(PASTA, nome + '.mjpeg'); fs.writeFileSync(filme, '');
  const nav = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--use-file-for-fake-video-capture=' + filme] }); abertos.push({ evaluate: () => nav.close() });
  const c = await nav.newContext({ ...devices['Pixel 7'], permissions: ['camera'] }), p = await c.newPage(), rede = new Cliente(null, () => {}); p.setDefaultTimeout(20000); p.on('pageerror', x => erros.push(nome + ': ' + x.message));
  await p.exposeFunction('ponte', async (q, ...x) => { if (q === 'procurar') { await espera(400); return '[]'; } if (q === 'apontar') return void rede.apontar(JSON.parse(x[0])); if (!rede.d) return '0\n'; const r = await rede.pedir(x[0], JSON.parse(x[1]), Math.min(x[2], 32000)); return r.status + '\n' + r.texto; });
  await p.addInitScript(PONTE); await p.goto(casa);
  /** Foto da tela do PC, meio torta e desfocada como a de um celular na mão. */
  const filmar = async tela => { fs.writeFileSync(filme + '.png', await tela.screenshot()); execFileSync('python3', ['-I', '-c', 'import sys\nfrom PIL import Image, ImageFilter\ni=Image.open(sys.argv[1]).convert("RGB").rotate(4, Image.BICUBIC, fillcolor=(60,55,50)).filter(ImageFilter.GaussianBlur(.7)).resize((1280,720), Image.LANCZOS)\ni=Image.blend(i, Image.new("RGB", i.size, (120,110,95)), .25)\nimport io\nb=io.BytesIO(); i.save(b,"JPEG",quality=80); open(sys.argv[2],"wb").write(b.getvalue()*4)', filme + '.png', filme]); };
  return { p, rede, filmar, foto: f => p.screenshot({ path: `${PASTA}/${f}.png` }) };
}

(async () => { try {
  const T = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', wasm: 'application/wasm', woff2: 'font/woff2', webmanifest: 'application/json' };
  const s = http.createServer((q, r) => { const f = path.join(PROGRAMA, 'app', q.url.split('?')[0] === '/' ? 'index.html' : decodeURIComponent(q.url.split('?')[0])); try { r.writeHead(200, { 'Content-Type': T[f.split('.').pop()] || 'text/plain' }); r.end(fs.readFileSync(f)); } catch { r.writeHead(404); r.end(); } }).listen(0, '127.0.0.1'); await new Promise(r => s.on('listening', r)); casa = `http://localhost:${s.address().port}/`;
  [eA, a] = await pc('A', 47811); await criar(a, 'Loja do Teste'); await no(a, '(E, s) => s.gravar("produto_salvar", { nome: "Coxinha", preco: 7, custo: 2, estoque_inicial: 100, favorito: true }).then(() => s.sincronizar())');
  await abreQr(a); await a.screenshot({ path: PASTA + '/1-pc.png' }); const q1 = await desenho(a); ok('PC tem a aba Conectar dispositivos com o QR Code', true);

  const x = await celular('x'); await x.p.getByText('Não achei o PC da loja').waitFor(); await x.foto('2-nao-achei'); await x.filmar(a); await bt(x.p, 'Escanear QR Code').click(); await x.p.locator('.visor').waitFor(); await espera(250); await x.foto('3-camera');
  await x.p.getByText('Digite seu PIN').waitFor(); ok('câmera lê o QR Code da tela e conecta, sem PIN do Admin', true); await a.getByText('Celular Android conectado').waitFor(); await a.locator('.linhas li', { hasText: 'Celular Android' }).waitFor(); await ate('PC avisa quem entrou e troca o QR Code', async () => (await desenho(a)) !== q1); await a.screenshot({ path: PASTA + '/4-entrou.png' });
  await pin(x.p, '246810'); await no(x.p, '(E, s) => s.sincronizar()'); ok('celular recebe os produtos', (await estoque(x.p)) === 100);

  // o mesmo QR Code não serve duas vezes
  const y = await celular('y'); await y.p.getByText('Não achei o PC da loja').waitFor(); fs.copyFileSync(path.join(PASTA, 'x.mjpeg'), path.join(PASTA, 'y.mjpeg')); await bt(y.p, 'Escanear QR Code').click(); await y.p.getByText('Código incorreto ou vencido').waitFor(); ok('QR Code usado é recusado', true);

  // PC desligado na hora de ler: explica e tenta de novo sem escanear outra vez
  await y.filmar(a); await eA.evaluate(({ app }) => app.quit()).catch(() => {}); await espera(3000); await bt(y.p, 'Escanear QR Code').click(); await y.p.getByText('Não cheguei no PC da loja').waitFor({ timeout: 40000 }); ok('PC não responde: diz o que conferir', true); await espera(300); await y.foto('5-nao-cheguei');
  [eA, a] = await pc('A', 47811); await pin(a, '246810'); await bt(y.p, 'Tentar de novo').click(); await y.p.getByText('Digite seu PIN').waitFor({ timeout: 40000 }); ok('Tentar de novo conecta com o mesmo QR Code', true);

  // o PC mudou de endereço e o Wi-Fi não deixa achar: escanear religa o celular que já era da loja
  await eA.evaluate(({ app }) => app.quit()).catch(() => {}); await espera(3000); [eA, a] = await pc('A', 47822); await pin(a, '246810'); await abreQr(a);
  await no(x.p, `(E, s) => s.enfileirar('cliente_salvar', { id: crypto.randomUUID(), nome: 'Cliente do celular' }).then(() => 1)`); await ate('sem achar o PC, o cadastro espera no celular', () => no(x.p, 'E => !E.online && E.fila.length === 1'), 40000); await x.p.locator('.topo-cel .nuvem').click(); await espera(900); await x.foto('6-sem-pc');
  await x.filmar(a); await bt(x.p, 'Escanear o QR Code do PC').click(); await ate('celular que perdeu o PC volta pelo QR Code', () => no(x.p, 'E => E.online && !E.fila.length'), 40000); await ate('e o que estava parado chega', () => no(a, `E => [...E.clientes.values()].some(c => c.nome === 'Cliente do celular')`));
  ok('continua o mesmo aparelho', (await a.locator('.linhas li').count()) === 3);

  // QR Code de outra loja
  const [, b] = await pc('B', 47833); await bt(b, 'Criar outra loja').click({ timeout: 3000 }).catch(() => {}); await criar(b, 'Outra loja'); await abreQr(b); await x.filmar(b); await eA.evaluate(({ app }) => app.quit()).catch(() => {}); await x.p.keyboard.press('Escape'); await x.p.waitForFunction(() => import('./js/base.js').then(b => !b.E.online), null, { timeout: 40000 }); await x.p.locator('.topo-cel .nuvem').click(); await bt(x.p, 'Escanear o QR Code do PC').click(); await x.p.getByText('Este QR Code é de outra loja.').waitFor(); ok('QR Code de outra loja é recusado', true);

  // vence sozinho
  await b.evaluate(() => { const r = window.setTimeout; window.setTimeout = (f, ms, ...z) => r(f, ms === 840000 ? 900 : ms, ...z); location.hash = 'inicio'; }); await espera(300); await b.evaluate(() => { location.hash = 'dispositivos'; }); await bt(b, 'Mostrar outro QR Code').waitFor(); await b.screenshot({ path: PASTA + '/7-vencido.png' }); const v = await desenho(b); await bt(b, 'Mostrar outro QR Code').click(); await ate('QR Code vence e troca por outro', async () => (await desenho(b)) !== v);
  ok('nenhum erro nas páginas: ' + erros.join(' | '), !erros.length); console.log(`QR Code: ${n} verificações OK`);
} catch (e) { console.log('FALHOU', e.message.slice(0, 700), (e.stack.match(/qrcode\.cjs:\d+/) || [])[0], erros.join(' | ')); process.exitCode = 1; await a?.screenshot({ path: PASTA + '/falha-a.png', timeout: 3000 }).catch(() => {}); }
for (const e of abertos) await Promise.race([e.evaluate(({ app }) => app.quit()).catch(() => {}), espera(1500)]); await espera(2500); process.exit(); })();
