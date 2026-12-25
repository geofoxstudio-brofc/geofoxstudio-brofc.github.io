// A loja morando no PC: um PC cria, outro aparelho acha sozinho no Wi-Fi, falta luz, o PC quebra e a loja volta da cópia.
// Uso: ELETRON=.../electron PROGRAMA=pasta-do-programa PASTA=pasta-nova TAMPINHA_PG=pasta-do-postgres node loja-no-pc.cjs
const { _electron } = require('playwright'), { execSync, spawn } = require('node:child_process'), fs = require('node:fs'), path = require('node:path');
const { ELETRON, PROGRAMA, PASTA } = process.env, espera = ms => new Promise(r => setTimeout(r, ms)), abertos = [], erros = [];
let n = 0, aA, a, aB, b, aC, c; const ok = (t, x) => { if (!x) throw new Error('NÃO: ' + t); n++; console.log('  ok', t); };
const abre = async (nome, args = []) => {
  const D = path.join(PASTA, nome); fs.mkdirSync(D + '/baixados', { recursive: true });
  const e = await _electron.launch({ executablePath: ELETRON, args: ['--no-sandbox', PROGRAMA, ...args], env: { ...process.env, TAMPINHA_DADOS: D, TAMPINHA_COPIAS: D + '/copias' } }); abertos.push(e);
  await e.evaluate(({ app }, d) => app.setPath('downloads', d), D + '/baixados'); const p = await e.firstWindow(); p.setDefaultTimeout(12000); p.on('pageerror', x => erros.push(nome + ': ' + x.message)); await p.setViewportSize({ width: 1366, height: 768 }).catch(() => {}); return [e, p];
};
const bt = (p, x) => p.getByRole('button', { name: x }), foto = (p, f) => p.screenshot({ path: `${PASTA}/${f}.png` });
const pin = async (p, v) => { await p.getByText('Digite seu PIN').waitFor(); await p.keyboard.type(v); await p.locator('main.tela').waitFor(); };
const no = (p, f, x) => p.evaluate(`(async x => { const s = await import('./js/sessao.js'), b = await import('./js/base.js'), v = await import('./js/venda.js').catch(() => null), E = b.E; return (${f})(x, s, E, b, v); })(${JSON.stringify(x ?? null)})`);
const ate = async (t, f, ms = 20000) => { for (const fim = Date.now() + ms; Date.now() < fim; await espera(100)) if (await f().catch(() => false)) return ok(t, true); ok(t, false); };
const vender = async (p, qtd = 1) => { await p.evaluate(() => { location.hash = 'vender'; }); await p.locator('.produto', { hasText: 'Coxinha' }).waitFor(); for (let i = 0; i < qtd; i++) await p.locator('.produto', { hasText: 'Coxinha' }).click(); await p.keyboard.press('F2'); };
const caixa = async p => { await p.getByLabel('Dinheiro na gaveta').pressSequentially('10000'); await bt(p, 'Abrir caixa').click(); await p.waitForFunction(() => !document.querySelector('dialog')); await p.keyboard.press('F2'); };
const pix = async p => { await bt(p, 'Pix').click(); await bt(p, 'Concluir venda').click(); await p.getByText('Venda concluída').waitFor(); await bt(p, 'Nova venda').click(); };
const estoque = p => no(p, '(x, s, E) => [...E.produtos.values()].find(p => p.nome === "Coxinha")?.estoque'), fila = p => no(p, '(x, s, E) => E.fila.length');
/** Como puxar da tomada: mata o programa e o banco sem aviso. */
const semLuz = (e, nome) => { const pid = fs.readFileSync(path.join(PASTA, nome, 'loja/banco/postmaster.pid'), 'utf8').split('\n')[0], f = execSync(`pgrep -P ${pid} || true`).toString().trim().split('\n'); e.process().kill('SIGKILL'); for (const p of [pid, ...f]) try { process.kill(+p, 'SIGKILL'); } catch { /* já caiu junto */ } };
(async () => { try {
  let t = Date.now(); [aA, a] = await abre('A'); await a.getByText('Criar a loja').waitFor({ timeout: 60000 }); ok(`PC prepara tudo sozinho e pede só o nome da loja (${((Date.now() - t) / 1000).toFixed(1)} s)`, true); await foto(a, '1-criar');
  await a.getByLabel('Nome da loja').fill('Adega do Teste'); await a.getByLabel('Seu nome').fill('Ana'); await a.getByLabel('PIN de 6 números').fill('246810'); await a.getByLabel('Repita o PIN').fill('246810'); await bt(a, 'Criar loja').click();
  await a.getByText('Guarde este código').waitFor(); await foto(a, '2-codigo'); const cod = (await a.locator('.codigo').innerText()).replace(/\s/g, ''); ok('mostra o código de emergência', cod.length === 8); await bt(a, 'Já guardei').click(); await pin(a, '246810'); ok('Admin entra', true);
  await no(a, '(x, s) => s.gravar("produto_salvar", { nome: "Coxinha", preco: 7, custo: 2, estoque_inicial: 100, favorito: true }).then(() => s.sincronizar())'); await vender(a); await caixa(a); await pix(a); await ate('venda no PC baixa o estoque', async () => (await estoque(a)) === 99 && !(await fila(a)));

  // --- segundo aparelho
  t = Date.now(); [aB, b] = await abre('B', []); await b.getByText('Achei a loja Adega do Teste').waitFor(); ok(`outro aparelho acha a loja sozinho (${((Date.now() - t) / 1000).toFixed(1)} s)`, true); await foto(b, '3-achou');
  await b.getByLabel('PIN do Admin').fill('246810'); await bt(b, 'Continuar').click(); await pin(b, '246810'); await vender(b, 2); await bt(b, 'Usar o caixa 1').click(); await b.waitForFunction(() => !document.querySelector('dialog')); await b.keyboard.press('F2');
  t = Date.now(); await pix(b); await ate('venda do outro aparelho aparece no PC na hora', async () => (await estoque(a)) === 97, 4000); ok('avisos ao vivo dos dois lados', await a.evaluate(async () => (await import('./js/nuvem.js')).aoVivo()) && await b.evaluate(async () => (await import('./js/nuvem.js')).aoVivo()));
  await a.evaluate(() => { location.hash = 'ajustes'; }); await bt(a, /^Aparelhos/).click(); await bt(a, 'Conectar aparelho').click(); await a.locator('.qr svg').waitFor(); await foto(a, '4-conectar'); const link = await no(a, `async (x, s) => { const r = await s.gravar('convite_criar', {}), d = await TampinhaApp.loja.endereco(); return '#conectar=' + btoa(JSON.stringify({ i: d.ips, p: d.porta, d: d.digital, c: r.codigo })).replace(/=+$/, ''); }`); ok('quadrado leva o endereço do PC', link.length > 100); await a.keyboard.press('Escape');

  // --- janela fechada: segue atendendo
  await aA.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close()); await espera(300); ok('fechar a janela não desliga a loja', await aA.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; return !!w && !w.isVisible(); })); await vender(b); await pix(b); await ate('celular vende com a janela do PC fechada', async () => !(await fila(b)) && (await estoque(b)) === 96, 5000);

  // --- falta luz no PC no meio do movimento
  const DB = path.join(PASTA, 'B'); await aB.close(); await no(a, '(x, s) => s.sincronizar()'); semLuz(aA, 'A'); await espera(500);
  [aB, b] = await abre('B'); await pin(b, '246810'); await ate('sem o PC, o aparelho entra e avisa', () => b.getByText('Sem o PC da loja').first().isVisible()); await vender(b, 3); await pix(b); ok('e continua vendendo', (await fila(b)) >= 1); await foto(b, '5-sem-pc');
  t = Date.now(); [aA, a] = await abre('A', ['--escondido']); await ate(`luz voltou: a venda parada chega sozinha`, async () => !(await fila(b)), 40000); ok('aberto com o Windows, fica escondido', await aA.evaluate(({ BrowserWindow }) => !BrowserWindow.getAllWindows()[0].isVisible())); spawn(ELETRON, ['--no-sandbox', PROGRAMA], { stdio: 'ignore', env: { ...process.env, TAMPINHA_DADOS: path.join(PASTA, 'A') } }); await ate('o ícone da área de trabalho traz a janela de volta', () => aA.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible())); await pin(a, '246810'); await ate('nada se perdeu na queda de luz', async () => (await estoque(a)) === 93);

  // --- cópia de segurança e PIN esquecido
  await a.evaluate(() => { location.hash = 'ajustes'; }); await bt(a, /^Cópia/).click(); await a.getByText('As cópias se fazem sozinhas').waitFor(); await foto(a, '6-copia'); await bt(a, 'Baixar uma cópia agora').click(); await a.getByText(/Salvo na pasta Downloads: Tampinha copia/).waitFor(); const arq = path.join(PASTA, 'A/baixados', fs.readdirSync(path.join(PASTA, 'A/baixados'))[0]), txt = fs.readFileSync(arq, 'utf8'); ok('a cópia não mostra dados da loja', !/Coxinha|246810|custo/.test(txt));
  await bt(a, 'Baixar em Excel').click(); await a.getByText(/dados Adega do Teste .*xlsx/).waitFor(); await foto(a, '6b-excel');
  await vender(b); await pix(b); await ate('mais uma venda depois da cópia', async () => (await estoque(a)) === 92, 5000);
  await a.evaluate(async () => (await import('./js/sessao.js')).bloquear()); await bt(a, 'Esqueci o PIN').click(); await a.getByLabel('Código de emergência').fill(cod.toLowerCase()); await a.getByLabel('PIN novo de 6 números').fill('135792'); await a.getByLabel('Repita o PIN novo').fill('135792'); await foto(a, '7-esqueci'); await bt(a, 'Trocar o PIN').click(); await a.getByText('Guarde este código').waitFor(); await bt(a, 'Já guardei').click(); await pin(a, '135792'); ok('PIN esquecido resolvido com o código', true); await pin(b, '135792'); ok('PIN trocado fecha os outros acessos', true);

  // --- o PC da loja quebra de vez: outro PC assume pela cópia
  semLuz(aA, 'A'); await espera(500); fs.renameSync(path.join(PASTA, 'A'), path.join(PASTA, 'A-quebrado')); const copia = arq.replace('/A/', '/A-quebrado/');
  await vender(b, 2); await pix(b); ok('aparelho vende enquanto não há PC', (await fila(b)) >= 1);
  [aC, c] = await abre('C'); await c.getByText('Criar a loja').waitFor({ timeout: 60000 }); await bt(c, 'Trazer a loja de uma cópia').click(); await c.getByLabel('Arquivo da cópia').setInputFiles(copia); await c.getByLabel('PIN do Admin').fill('999111'); await bt(c, 'Trazer a loja').click(); await c.getByText('Este PIN não abre a cópia').first().waitFor(); ok('cópia não abre com outro PIN', true); await foto(c, '8-trazer');
  await c.getByLabel('PIN do Admin').fill('246810'); await bt(c, 'Trazer a loja').click(); await pin(c, '246810'); ok('loja de volta em outro PC', true); await b.getByText('Digite seu PIN').waitFor({ timeout: 40000 }); ok('aparelho acha o PC novo sozinho', true); await pin(b, '246810'); await ate('e a venda parada nele não se perde', async () => !(await fila(b))); await no(c, '(x, s) => s.sincronizar()'); await no(b, '(x, s) => s.sincronizar()');
  const ec = await estoque(c), eb = await estoque(b); ok(`números iguais nos dois (${ec} e ${eb})`, ec === eb && ec === 91);
  ok('nenhum erro nas páginas: ' + erros.join(' | '), !erros.length); console.log(`Loja no PC: ${n} verificações OK`);
} catch (e) { console.log('FALHOU', e.message.slice(0, 700), (e.stack.match(/loja-no-pc\.cjs:\d+/) || [])[0], erros.join(' | ')); process.exitCode = 1; for (const [k, p] of Object.entries({ a, b, c })) await p?.screenshot({ path: `${PASTA}/falha-${k}.png`, timeout: 3000 }).catch(() => {}); }
for (const e of abertos) await Promise.race([e.evaluate(({ app }) => app.quit()).catch(() => {}), espera(1500)]); await espera(2500); process.exit(); })();
