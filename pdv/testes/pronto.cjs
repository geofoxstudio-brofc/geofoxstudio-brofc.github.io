// Aplicativo com o servidor já dentro: abre, cria a loja sem digitar endereço nem código, e o celular entra só com o PIN do Admin.
// Uso: PDV_SITE=... PDV_URL=... PDV_CHAVE=... PDV_CODIGO=... node pronto.cjs   (só em banco de testes)
const { chromium, devices } = require('playwright'), assert = require('node:assert/strict');
const { PDV_SITE: S, PDV_URL: url, PDV_CHAVE: chave, PDV_CODIGO: codigo, PDV_FOTOS } = process.env;
let n = 0; const ok = (nome, c) => { assert.ok(c, nome); n++; console.log('  ok', nome); };
(async () => {
  const b = await chromium.launch(), erros = [];
  const abre = async o => { const c = await b.newContext({ locale: 'pt-BR', serviceWorkers: 'block', ...o }); await c.route('**/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'window.PDV = ' + JSON.stringify({ url, chave, codigo }) })); const p = await c.newPage(); p.setDefaultTimeout(9000); p.on('pageerror', e => erros.push(e.message)); return p; };
  const bt = (p, x) => p.getByRole('button', { name: x }), foto = (p, f) => PDV_FOTOS && p.screenshot({ path: `${PDV_FOTOS}/${f}.png` });
  const pc = await abre({ viewport: { width: 1366, height: 768 } }); await pc.goto(S);
  await pc.getByText('Criar a loja').waitFor(); ok('abre direto em Criar a loja', !(await pc.getByLabel('Código de instalação').count()) && !(await pc.getByLabel('Endereço do projeto').count())); await foto(pc, 'pronto-1-criar');
  await pc.getByLabel('Nome da loja').fill('Adega Pronta'); await pc.getByLabel('Seu nome').fill('Ana'); await pc.getByLabel('PIN de 6 números').fill('123456'); await pc.getByLabel('Repita o PIN').fill('123456'); await bt(pc, 'Criar loja').click(); await pc.getByText('fácil demais').first().waitFor(); ok('recusa PIN fácil', true);
  await pc.getByLabel('PIN de 6 números').fill('246810'); await pc.getByLabel('Repita o PIN').fill('246810'); await bt(pc, 'Criar loja').click(); await bt(pc, 'Já guardei').click(); await pc.getByText('Digite seu PIN').waitFor(); ok('loja criada', true);
  const cel = await abre({ ...devices['Pixel 7'] }); await cel.goto(S); await cel.getByText('Primeira vez neste aparelho').waitFor(); await foto(cel, 'pronto-2-celular');
  await cel.getByLabel('PIN do Admin').fill('111222'); await bt(cel, 'Continuar').click(); await cel.getByText('PIN incorreto. Restam 4 tentativas.').first().waitFor(); ok('PIN errado avisa', true);
  await cel.getByLabel('PIN do Admin').fill('246810'); await bt(cel, 'Continuar').click(); await cel.getByText('Digite seu PIN').waitFor(); ok('celular entra só com o PIN do Admin', true); await foto(cel, 'pronto-3-pin');
  await cel.reload(); await cel.getByText('Digite seu PIN').waitFor(); ok('da segunda vez já abre no PIN', true);
  const x = await abre({}); await x.goto(S); await bt(x, 'Usar um código').click(); await x.getByLabel('Código de 8 letras e números').waitFor(); await bt(x, 'Voltar').click(); await bt(x, 'Ver a demonstração').click(); await x.getByText('Quem vai usar?').waitFor({ timeout: 40000 }); await bt(x, 'Sair da demonstração').click(); await x.getByText('Primeira vez neste aparelho').waitFor(); ok('demonstração continua a um toque, e volta', true);
  assert.deepEqual(erros, []); await b.close(); console.log(`Aplicativo pronto: ${n} verificações OK`);
})().catch(e => { console.error('FALHOU', e.message.slice(0, 600)); process.exit(1); });
