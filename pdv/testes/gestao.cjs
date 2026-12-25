// Testa, na demonstração (sem servidor): câmera, importação CSV, planilha, impressão e telas do Admin no celular.
// Uso: PDV_SITE=... PDV_VIDEO=codigo.y4m PDV_FOTOS=pasta node gestao.cjs
const { chromium, devices } = require('playwright'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { PDV_SITE: S, PDV_VIDEO, PDV_FOTOS = '/tmp' } = process.env;
let n = 0; const ok = (nome, c) => { assert.ok(c, nome); n++; console.log('  ok', nome); };
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + PDV_VIDEO] });
  const c = await b.newContext({ ...devices['Pixel 7'], locale: 'pt-BR', permissions: ['camera'] }), p = await c.newPage(), erros = []; p.setDefaultTimeout(8000);
  p.on('pageerror', e => erros.push(e.message)); p.on('console', m => m.type() === 'error' && erros.push(m.text()));
  const bt = (name, exact = false) => p.getByRole('button', { name, exact }), foto = f => p.screenshot({ path: `${PDV_FOTOS}/g-${f}.png` }), vai = async r => { await p.evaluate(x => { location.hash = x; }, r); await p.waitForTimeout(250); };
  const baixa = async (f, arq) => { const [d] = await Promise.all([p.waitForEvent('download'), f()]); await d.saveAs(path.join(PDV_FOTOS, arq)); return path.join(PDV_FOTOS, arq); };
  try {
    await p.goto(S); await bt('Ver a demonstração').click(); await p.getByText('Quem vai usar?').waitFor({ timeout: 30000 }); await bt('Ana').click(); for (const k of '123456') await p.locator('.teclado').getByRole('button', { name: k, exact: true }).click(); await p.locator('.barra-baixo, nav').first().waitFor(); await p.locator('.colunas').waitFor(); await foto('inicio');
    ok('demonstração sem estoque negativo', await p.evaluate(async () => { const { E } = await import('./js/base.js'); return [...E.produtos.values()].every(x => Number(x.estoque) >= 0); }));
    // câmera
    await vai('vender'); await bt('Ler com a câmera').or(p.locator('.busca ~ button')).first().click(); await p.getByText('Último código: 7890000000017').waitFor(); await foto('camera'); ok('câmera lê o código de barras', true); await p.locator('dialog').getByRole('button', { name: 'Fechar' }).click();
    ok('produto lido entrou na venda', (await p.locator('.barra-carrinho').innerText()).includes('Ver venda')); await bt('Ver venda').click(); await foto('carrinho'); await bt('Limpar venda').click(); await p.locator('dialog').last().getByRole('button', { name: /Limpar/ }).click(); await p.waitForTimeout(200);
    // importação
    const csv = path.join(PDV_FOTOS, 'nex.csv'); fs.writeFileSync(csv, Buffer.from('Descrição;Cód. Barras;Categoria;Preço Venda;Custo;Estoque\r\nTônica lata;7890000000994;Refrigerantes;R$ 7,50;4,10;36\r\n"Vinho tinto ""Seco""; 750 ml";7890000000987;Vinhos;1.249,90;800,00;2\r\nCoxinha;;Salgados;9,99;1;1\r\n', 'latin1'));
    await vai('ajustes'); await bt(/^Importar/).click(); await p.locator('input[type=file]').setInputFiles(csv); await p.getByText('Confira qual coluna').waitFor(); await foto('importar'); await bt(/^Importar 3|^Importar os|^Importar$/).last().click(); await p.getByText('Importação terminada').waitFor();
    ok('importa CSV do Windows sem repetir', (await p.locator('dialog').innerText()).includes('2 novos')); await bt('Certo').click();
    ok('acentos, preço com milhar e categoria nova', await p.evaluate(async () => { const { E } = await import('./js/base.js'), s = await import('./js/sessao.js'); await s.sincronizar(); const v = [...E.produtos.values()].find(x => x.nome === 'Vinho tinto "Seco"; 750 ml'), t = [...E.produtos.values()].find(x => x.nome === 'Tônica lata'); return Number(v?.preco) === 1249.9 && Number(t?.estoque) === 36 && E.categorias.some(g => g.nome === 'Vinhos'); }));
    // planilhas, cópia e impressão
    await vai('relatorios'); await bt('Este mês').or(p.getByRole('radio', { name: /7 dias|mês/i })).first().click().catch(() => {}); await p.locator('.resumo').waitFor(); await foto('relatorio'); await baixa(() => bt('Excel').click(), 'relatorio.xlsx'); ok('baixa relatório em Excel', true);
    await p.evaluate(() => { window.print = () => { window.impresso = document.body.innerText.length; }; }); await bt('PDF').click(); await p.waitForFunction(() => window.impresso > 200 || document.querySelector('iframe')); ok('abre a impressão para salvar em PDF', true); await p.emulateMedia({ media: 'print' }); await foto('impressao'); await p.emulateMedia({ media: null });
    await vai('ajustes'); await bt(/^Cópia|^Backup/).first().click(); await baixa(() => bt(/Excel/).first().click(), 'dados.xlsx'); const j = JSON.parse(fs.readFileSync(await baixa(() => bt(/completa/).first().click(), 'copia.json'))); ok('cópia completa tem tudo', j.vendas.length > 20 && j.caixas.length === 6 && j.produtos.length > 20 && j.historico.length > 20); await foto('copia');
    for (const r of ['caixa', 'historico', 'estoque', 'clientes', 'contas']) { await vai(r); await p.waitForTimeout(400); await foto(r); }
    assert.deepEqual(erros, [], 'erros no console'); console.log(`Gestão: ${n} verificações OK`);
  } catch (e) { console.log('FALHOU depois de', n, '->', e.message.split('\n').slice(0, 5).join(' | ').slice(0, 600), (e.stack.match(/gestao\.cjs:\d+/) || [])[0]); console.log(erros.slice(0, 5)); await foto('falha').catch(() => {}); process.exitCode = 1; }
  await b.close();
})();
