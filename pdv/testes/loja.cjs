// Percorre o sistema como uma loja de verdade: um PC (Admin) e um celular (vendedor) ao mesmo tempo.
// Uso: PDV_SITE=... PDV_URL=... PDV_CHAVE=... PDV_CODIGO=... node loja.cjs   (só em banco de testes)
const { chromium, devices } = require('playwright'), assert = require('node:assert/strict');
const { PDV_SITE: S, PDV_URL, PDV_CHAVE, PDV_CODIGO, PDV_FOTOS } = process.env;
let n = 0; const ok = (nome, c) => { assert.ok(c, nome); n++; console.log('  ok', nome); };
(async () => {
  const b = await chromium.launch(), erros = [];
  const vigia = (p, q) => { p.setDefaultTimeout(7000); p.on('pageerror', e => erros.push(q + ': ' + e.message)); p.on('console', m => m.type() === 'error' && !/ERR_INTERNET_DISCONNECTED|WebSocket|Failed to load resource|SemRede/.test(m.text()) && erros.push(q + ': ' + m.text())); return p; };
  const cPc = await b.newContext({ viewport: { width: 1366, height: 768 }, locale: 'pt-BR' }), cCel = await b.newContext({ ...devices['Pixel 7'], locale: 'pt-BR' });
  let pc = vigia(await cPc.newPage(), 'pc'), cel = vigia(await cCel.newPage(), 'cel');
  const bt = (p, name, exact = false) => p.getByRole('button', { name, exact }), foto = (p, f) => PDV_FOTOS && p.screenshot({ path: `${PDV_FOTOS}/${f}.png` });
  const dl = (p, nome, o) => p.locator('dialog').last().getByLabel(nome, o);
  const livre = p => p.waitForFunction(() => !document.querySelector('dialog'));
  const vai = async (p, r) => { await p.evaluate(x => { location.hash = x; }, r); await p.waitForTimeout(150); };
  const no = (p, f, x) => p.evaluate(`(async x => { const s = await import('./js/sessao.js'), b = await import('./js/base.js'), E = b.E; return (${f})(x, s, E, b); })(${JSON.stringify(x ?? null)})`);
  const pin = async (p, v) => { for (const k of v) await p.locator('.teclado').last().getByRole('button', { name: k, exact: true }).click(); };
  const ate = async (nome, f, ms = 7000) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await f().catch(() => null); if (v) return ok(nome, true); await new Promise(r => setTimeout(r, 120)); } ok(nome, false); };
  const produto = (p, nome) => p.locator('.produto', { hasText: nome });
  try {
    // --- instalação e cadastros pelo PC
    const t0 = Date.now(); await pc.goto(S); await bt(pc, 'Usar na minha loja').click({ timeout: 25000 }); if (Date.now() - t0 > 3000) console.log('  abertura demorou', Date.now() - t0, 'ms');
    await pc.getByLabel('Endereço do projeto').fill(PDV_URL); await pc.getByLabel('Chave pública').fill(PDV_CHAVE); await bt(pc, 'Continuar').click();
    await pc.getByLabel('Código de instalação').fill(PDV_CODIGO); await pc.getByLabel('Nome da loja').fill('Adega do Teste'); await pc.getByLabel('Seu nome').fill('Ana Lima');
    await pc.getByLabel('PIN de 6 números').fill('246810'); await pc.getByLabel('Repita o PIN').fill('246810'); await pc.getByLabel('Nome deste aparelho').fill('PC do balcão'); await bt(pc, 'Criar loja').click(); await bt(pc, 'Já guardei').click();
    await pc.getByText('Digite seu PIN').waitFor(); await pc.keyboard.type('111222'); await pc.getByText('PIN incorreto').waitFor(); await pc.keyboard.type('246810'); await pc.getByRole('heading', { name: /Ana/ }).waitFor(); ok('instala e entra com PIN', true);
    await vai(pc, 'produtos'); await bt(pc, 'Categorias').click(); await bt(pc, 'Nova categoria').click(); await dl(pc, 'Nome').fill('Bebidas'); await bt(pc, 'Salvar categoria').click(); await pc.getByText('Categoria salva').waitFor(); await pc.keyboard.press('Escape');
    const novo = async (nome, preenche) => { await bt(pc, 'Novo produto').click(); await dl(pc, 'Nome', { exact: true }).fill(nome); await preenche(); await bt(pc, 'Salvar produto').click(); await pc.locator('dialog').waitFor({ state: 'detached' }); };
    await novo('Cerveja lata', async () => { await dl(pc, 'Código de barras').fill('7891000000017'); await dl(pc, 'Categoria').last().selectOption({ label: 'Bebidas' }); await dl(pc, 'Custo', { exact: true }).pressSequentially('300'); await dl(pc, 'Preço de venda').pressSequentially('500'); await dl(pc, 'Estoque agora').fill('24'); await dl(pc, 'Avisar quando').fill('10'); await pc.getByText('Favorito').click(); });
    await novo('Whisky 1 L', async () => { await dl(pc, 'Custo', { exact: true }).pressSequentially('8000'); await dl(pc, 'Preço de venda').pressSequentially('12000'); await dl(pc, 'Estoque agora').fill('1'); });
    await novo('Dose de whisky', async () => { await pc.getByRole('radio', { name: 'Dose de garrafa' }).click(); await dl(pc, 'Sai de qual garrafa').selectOption({ label: 'Whisky 1 L' }); await dl(pc, 'Quantas doses').fill('20'); await dl(pc, 'Preço de venda').pressSequentially('1000'); ok('custo da dose calculado', (await pc.locator('.tripla output').first().innerText()).includes('4,00')); await foto(pc, 'pc-produto'); });
    await novo('Fardo 12 latas', async () => { await pc.getByRole('radio', { name: 'Fardo' }).click(); await dl(pc, 'Qual unidade').selectOption({ label: 'Cerveja lata' }); await dl(pc, 'Quantas unidades').fill('12'); await dl(pc, 'Preço de venda').pressSequentially('5000'); });
    await vai(pc, 'ajustes'); await bt(pc, 'Nova pessoa').click(); await dl(pc, 'Nome', { exact: true }).fill('Bruno'); await dl(pc, 'PIN', { exact: false }).last().fill('1357'); await bt(pc, 'Salvar', true).click(); await pc.getByText('Pessoa salva').waitFor();
    await pc.evaluate(() => { location.hash = 'dispositivos'; }); await pc.locator('.qr:not(.indo) svg').waitFor(); await foto(pc, 'pc-conectar');
    const cod = (await pc.locator('.codigo').innerText()).replace(/\s/g, ''), link = S + '#conectar=' + Buffer.from(JSON.stringify({ u: PDV_URL, k: PDV_CHAVE, c: cod })).toString('base64url');
    await vai(pc, 'inicio'); await vai(pc, 'dispositivos'); await pc.locator('.qr:not(.indo) svg').waitFor(); const cod2 = (await pc.locator('.codigo').innerText()).replace(/\s/g, ''); ok('cada abertura mostra outro código', cod !== cod2);
    const cIp = await b.newContext(), ip = vigia(await cIp.newPage(), 'iphone'); await ip.goto(S); await bt(ip, 'Usar na minha loja').click(); await ip.getByLabel('Endereço do projeto').fill(S + '#conectar=' + Buffer.from(JSON.stringify({ u: PDV_URL, k: PDV_CHAVE, c: cod2 })).toString('base64url')); await bt(ip, 'Continuar').click(); await ip.getByText('Quem vai usar?').waitFor(); ok('conecta colando o link (iPhone)', true); await cIp.close();

    // --- celular entra pelo link do QR code
    await cel.goto(link); await cel.getByText('Quem vai usar?').waitFor(); await bt(cel, 'Bruno').click(); await pin(cel, '1357'); await bt(cel, 'Entrar').click(); await cel.getByRole('heading', { name: /Bruno/ }).waitFor(); ok('celular conecta pelo link e vendedor entra', true);
    await vai(cel, 'produtos'); await cel.getByText('Cerveja lata', { exact: true }).waitFor(); ok('vendedor não vê custo nem margem', !/Margem|Custo/.test(await cel.locator('.tela').innerText()));
    await bt(cel, 'Mais').click(); ok('vendedor não tem estoque, contas, relatórios nem conectar dispositivos', !/Estoque|Contas|Relatórios|Conectar/.test(await cel.locator('dialog').innerText())); await cel.keyboard.press('Escape');
    await bt(cel, 'Mais').click(); await cel.locator('dialog').getByRole('button', { name: 'Trocar usuário' }).click(); await cel.getByText('Quem vai usar?').waitFor(); ok('Trocar usuário pelo Mais, no celular', !(await cel.locator('dialog').count())); await bt(cel, 'Bruno').click(); await pin(cel, '1357'); await bt(cel, 'Entrar').click().catch(() => {}); await cel.locator('main.tela').waitFor();
    ok('dados do celular sem custo', !JSON.stringify(await no(cel, 'async (x, s, E) => [[...E.produtos.values()], E.custos]')).includes('custo'));

    // --- venda no PC com leitor de código e atalhos
    await vai(pc, 'vender'); await pc.keyboard.type('7891000000017'); await pc.keyboard.press('Enter'); await pc.keyboard.type('3*7891000000017'); await pc.keyboard.press('Enter');
    await ate('leitor de código e 3*', async () => (await pc.locator('.itens .passo span').innerText()) === '4');
    await pc.keyboard.press('F2'); await pc.getByText('Conte o dinheiro').waitFor(); await dl(pc, 'Dinheiro na gaveta').pressSequentially('10000'); await bt(pc, 'Abrir caixa').click(); await pc.getByText('Caixa aberto').waitFor();
    await pc.keyboard.press('F3'); await dl(pc, 'Valor').pressSequentially('100'); await foto(pc, 'pc-desconto'); await pc.keyboard.press('Enter'); await pc.keyboard.press('F4'); await dl(pc, 'Aparece no recibo').fill('Bem gelada'); await bt(pc, 'Salvar observação').click();
    await pc.keyboard.press('F9'); await dl(pc, 'Endereço').fill('Rua A, 10'); await dl(pc, 'Taxa').pressSequentially('700'); await bt(pc, 'Salvar entrega').click(); await pc.keyboard.press('F6'); await pc.getByText('Quem vendeu?').waitFor(); await pc.keyboard.press('Escape');
    await foto(pc, 'pc-vender'); await pc.keyboard.press('F2'); await pc.locator('.pagamento').waitFor(); await pc.keyboard.press('1'); await dl(pc, 'Dinheiro recebido').pressSequentially('5000'); await foto(pc, 'pc-pagamento'); ok('troco calculado (20 - 1 + 7 = 26)', (await pc.locator('.troco-previsto').innerText()).includes('24,00'));
    await pc.keyboard.press('F2'); await pc.getByText('Venda concluída').waitFor(); await foto(pc, 'pc-pronta'); await bt(pc, 'Nova venda').click(); ok('venda concluída por atalhos', true);
    await ate('celular vê o estoque novo em tempo real', () => no(cel, "async (x, s, E) => s.estoqueDe([...E.produtos.values()].find(p => p.nome === 'Cerveja lata')) === 20"), 5000);

    // --- celular sem internet: abre caixa, vende, fecha no meio e volta
    await cel.evaluate(() => navigator.serviceWorker.ready); await cel.waitForTimeout(400);
    await cCel.setOffline(true); await vai(cel, 'caixa'); await bt(cel, 'Abrir caixa').click(); await dl(cel, 'Dinheiro na gaveta').pressSequentially('5000'); await cel.locator('dialog').getByRole('button', { name: 'Abrir caixa' }).click(); await cel.getByText('Dinheiro na gaveta agora').waitFor();
    await vai(cel, 'vender'); await bt(cel, 'Todos').or(cel.getByRole('tab', { name: 'Todos' })).first().click(); await produto(cel, 'Cerveja lata').click(); await produto(cel, 'Cerveja lata').click(); await produto(cel, 'Dose de whisky').click(); await foto(cel, 'cel-vender');
    await cel.close(); cel = vigia(await cCel.newPage(), 'cel'); await cel.goto(S); await cel.getByText('Quem vai usar?').waitFor(); ok('abre sem internet', await cel.getByText('Sem internet. Dá para entrar').isVisible()); await foto(cel, 'cel-semrede');
    await bt(cel, 'Bruno').click(); await pin(cel, '9999'); await bt(cel, 'Entrar').click(); await cel.getByText('PIN incorreto').waitFor(); await pin(cel, '1357'); await bt(cel, 'Entrar').click();
    await cel.getByText('Venda em andamento recuperada').waitFor(); ok('recupera a venda depois de fechar no meio', (await cel.locator('.barra-carrinho').innerText()).includes('3 itens'));
    await bt(cel, 'Ver venda').click(); await foto(cel, 'cel-carrinho'); await bt(cel, 'Concluir').click(); await bt(cel, /^Dinheiro/).click(); await foto(cel, 'cel-pagamento'); await bt(cel, 'Concluir venda').click(); await cel.getByText('Venda concluída').waitFor(); ok('conclui sem internet no mesmo caixa', true); await bt(cel, 'Nova venda').click();
    await cel.close(); cel = vigia(await cCel.newPage(), 'cel'); await cel.goto(S); await cel.getByText('2 registros guardados').waitFor(); ok('mostra o que falta sincronizar', true); await bt(cel, 'Bruno').click(); await pin(cel, '1357'); await bt(cel, 'Entrar').click(); await cel.getByRole('heading', { name: /Bruno/ }).waitFor();
    await vai(cel, 'caixa'); ok('caixa certo antes de sincronizar', (await cel.locator('.gaveta').innerText()).includes('70')); await cCel.setOffline(false);
    await ate('fila enviada sozinha', () => no(cel, 'async (x, s, E) => E.fila.length === 0'), 9000);
    await ate('PC recebe a venda offline uma vez só', () => no(pc, "async (x, s, E) => E.caixas.length === 2 && E.caixas.find(c => c.id !== E.caixaId).saldo.qtd === 1 && s.estoqueDe([...E.produtos.values()].find(p => p.nome === 'Cerveja lata')) === 18"));
    await vai(cel, 'caixa'); await ate('caixa igual depois de sincronizar', async () => (await cel.locator('.gaveta').innerText()).includes('70'));

    // --- resposta perdida: a venda chega ao servidor, mas o aparelho não fica sabendo
    let cortar = true; await cel.route('**/rpc/pdv_enviar', async r => { if (cortar) { cortar = false; await r.fetch(); await r.abort(); } else await r.continue(); });
    await vai(cel, 'vender'); await cel.getByRole('tab', { name: 'Todos' }).click(); await produto(cel, 'Cerveja lata').click(); await bt(cel, 'Ver venda').click(); await bt(cel, 'Concluir').click(); await bt(cel, /^Pix/).click(); await bt(cel, 'Concluir venda').click(); await bt(cel, 'Nova venda').click();
    await no(cel, 'async (x, s) => { await new Promise(r => setTimeout(r, 300)); await s.sincronizar(); }'); await ate('resposta perdida não duplica', () => no(cel, "async (x, s, E) => E.fila.length === 0 && s.caixaAtual().saldo.qtd === 2 && s.estoqueDe([...E.produtos.values()].find(p => p.nome === 'Cerveja lata')) === 17"), 14000);

    // --- a venda foi aceita, mas a internet caiu antes de voltarem os números: nada some da tela, nem fechando o aplicativo
    await cel.route('**/rpc/pdv_sincronizar', r => r.abort()); await produto(cel, 'Cerveja lata').click(); await bt(cel, 'Ver venda').click(); await bt(cel, 'Concluir').click(); await bt(cel, /^Pix/).click(); await bt(cel, 'Concluir venda').click(); await bt(cel, 'Nova venda').click();
    const meio = "async (x, s, E) => E.fila.length === 0 && s.caixaAtual()?.saldo.qtd === 3 && s.estoqueDe([...E.produtos.values()].find(p => p.nome === 'Cerveja lata')) === 16"; await ate('caixa e estoque certos no meio da sincronização', () => no(cel, meio));
    await cCel.setOffline(true); await cel.close(); cel = vigia(await cCel.newPage(), 'cel'); await cel.goto(S); await bt(cel, 'Bruno').click(); await pin(cel, '1357'); await bt(cel, 'Entrar').click(); await cel.locator('main.tela').waitFor(); await ate('e continuam certos ao reabrir sem internet', () => no(cel, meio));
    await cCel.setOffline(false); await ate('e sem contar duas vezes depois', () => no(cel, meio.replace('E.fila.length', 'E.enviados.length')), 9000); await vai(cel, 'vender'); await cel.getByRole('tab', { name: 'Todos' }).click();

    // --- vendedor precisa do Admin: desconto alto e estoque negativo
    await produto(cel, 'Fardo 12').click(); await produto(cel, 'Fardo 12').click(); await bt(cel, 'Ver venda').click(); await bt(cel, 'Desconto').click(); await cel.getByRole('radio', { name: 'Em %' }).click(); await bt(cel, '20%').click(); await bt(cel, 'Aplicar desconto').click(); await bt(cel, 'Concluir').click();
    await cel.getByText('Autorização do Admin').waitFor(); const mot = await cel.locator('.motivos').innerText(); ok('avisa estoque negativo e desconto', /negativo/.test(mot) && /20%/.test(mot)); await foto(cel, 'cel-autorizar'); await pin(cel, '000000'); await cel.getByText('PIN incorreto').waitFor(); await pin(cel, '246810');
    await bt(cel, /^Fiado/).click(); await bt(cel, 'Cadastrar cliente').click(); await dl(cel, 'Nome', { exact: true }).fill('Carlos'); await dl(cel, 'Telefone').fill('11 98888-7777'); await bt(cel, 'Salvar cliente').click(); await bt(cel, 'Concluir venda').click();
    await cel.getByText('Autorização do Admin').waitFor(); ok('avisa limite de fiado', /limite/.test(await cel.locator('.motivos').innerText())); await pin(cel, '246810'); await cel.getByText('Venda concluída').waitFor(); await bt(cel, 'Nova venda').click();
    await ate('autorizado não vira alerta', async () => (await no(pc, "async (x, s) => (await s.consultar('pdv_historico', { f: { alerta: true } })).length")) === 0 && (await no(cel, 'async (x, s, E) => E.fila.length')) === 0);
    await vai(cel, 'clientes'); await cel.getByText('Carlos').click(); await cel.getByText('Compra fiado').waitFor(); await bt(cel, 'Receber', true).click(); await dl(cel, 'Valor recebido').fill(''); await dl(cel, 'Valor recebido').pressSequentially('3000'); await bt(cel, 'Registrar recebimento').click(); await cel.getByText('Pagamento registrado').waitFor(); ok('fiado recebido (80 - 30)', (await cel.locator('dialog .topo').innerText()).replace(/\s/g, '').includes('50,00')); await foto(cel, 'cel-cliente'); await cel.keyboard.press('Escape');

    // --- pedido em aberto passa do celular para o PC
    await vai(cel, 'vender'); await cel.getByRole('tab', { name: 'Todos' }).click(); await produto(cel, 'Whisky 1 L').click(); await bt(cel, 'Ver venda').click(); await bt(cel, 'Guardar como pedido').click(); await dl(cel, 'Nome, mesa').fill('Mesa 4'); await bt(cel, 'Guardar pedido').click(); await cel.getByText('Pedido guardado').waitFor();
    await vai(pc, 'vender'); await pc.getByRole('button', { name: 'Pedidos em aberto: 1' }).click(); await pc.getByText('Mesa 4').click(); await livre(pc); await pc.keyboard.press('F2'); const conf = bt(pc, 'Continuar assim'); await pc.locator('.pagamento, .motivos').first().waitFor(); if (await conf.count()) await conf.click(); await pc.locator('.pagamento').waitFor();
    await bt(pc, /^Pix/).click(); await dl(pc, 'Valor em Pix').fill('5000'); await bt(pc, 'Somar e escolher').click(); await bt(pc, /^Débito/).click(); await bt(pc, 'Concluir venda').click(); await pc.getByText('Venda concluída').waitFor(); await bt(pc, 'Nova venda').click(); ok('pedido em aberto finalizado em outro aparelho, pago em duas formas', true);

    // --- cancelar e trocar
    await vai(pc, 'historico'); await pc.locator('tbody tr').first().click(); await bt(pc, 'Cancelar', true).click(); await dl(pc, 'Motivo do cancelamento').fill('Cliente desistiu'); await bt(pc, 'Cancelar venda').click(); await pc.getByText('Cancelada por').waitFor(); ok('cancela com motivo', true); await foto(pc, 'pc-historico'); await pc.keyboard.press('Escape');
    await pc.locator('tbody tr', { hasText: 'Entrega' }).click(); await bt(pc, 'Trocar ou devolver').click(); await bt(pc, 'Devolver um Cerveja lata').click(); await dl(pc, 'Motivo').fill('Lata amassada'); await bt(pc, 'Fazer a troca').click(); await pc.getByText('Vale-troca').waitFor(); ok('troca vira vale na venda nova', (await pc.locator('.carrinho .cab').innerText()).includes('4,75'));
    await produto(pc, 'Dose de whisky').or(pc.getByRole('tab', { name: 'Todos' })).first().click(); if (!(await pc.locator('.itens .passo').count())) await produto(pc, 'Dose de whisky').click(); await pc.keyboard.press('F2'); await pc.locator('.pagamento, .motivos').first().waitFor(); if (await conf.count()) await conf.click(); ok('falta só a diferença da troca', (await pc.locator('.falta').innerText()).includes('5,25')); await pc.keyboard.press('1'); ok('atalho da forma não digita no valor', (await dl(pc, 'Dinheiro recebido').inputValue()) === ''); await pc.keyboard.press('F2'); await bt(pc, 'Nova venda').click();

    // --- contas, estoque, relatório
    await vai(pc, 'contas'); await bt(pc, 'Nova conta').click(); await dl(pc, 'Descrição').fill('Aluguel'); await dl(pc, 'Valor', { exact: true }).pressSequentially('150000'); await dl(pc, 'Repetir').selectOption('mes'); await dl(pc, 'Quantas vezes').fill('3'); await bt(pc, 'Salvar conta').click(); await pc.getByText('Conta salva').waitFor(); ok('conta que se repete', (await pc.locator('tbody tr').count()) === 3);
    await vai(pc, 'estoque'); await bt(pc, 'Entrada').click(); await pc.locator('dialog').getByText('Fardo 12 latas').click(); await dl(pc, 'Quantos fardos').fill('3'); await dl(pc, 'Custo de cada fardo').pressSequentially('4200'); await bt(pc, 'Registrar entrada').click(); await pc.getByText('Estoque atualizado').waitFor(); await pc.keyboard.press('Escape');
    await vai(pc, 'relatorios'); await pc.getByRole('radio', { name: 'Vendedores' }).click(); await pc.locator('tbody tr', { hasText: 'Bruno' }).waitFor(); await foto(pc, 'pc-relatorio'); const [arq] = await Promise.all([pc.waitForEvent('download'), bt(pc, 'Excel').click()]); await arq.saveAs((PDV_FOTOS || '/tmp') + '/relatorio.xlsx'); ok('relatório em Excel', true);

    // --- fechar caixa contando cédulas
    await vai(pc, 'caixa'); const esp = await no(pc, 'async (x, s) => s.caixaAtual().saldo.formas'); await bt(pc, 'Fechar caixa').click(); await dl(pc, 'Quantas de R$ 100,00').fill('1'); await dl(pc, 'Quantas de R$ 20,00').fill('1'); await foto(pc, 'pc-contagem'); await bt(pc, 'Conferir').click(); const dif = 120 - esp.dinheiro - esp.pix - esp.debito - esp.credito; await foto(pc, 'pc-conferencia');
    ok('diferença do caixa', (await pc.locator('.diferenca').innerText()).replace(/\s/g, ' ').includes(Math.abs(dif).toLocaleString('pt-BR', { minimumFractionDigits: 2 }))); await pc.locator('dialog footer').getByRole('button', { name: 'Fechar caixa' }).click(); await pc.getByText('Nenhum caixa aberto neste aparelho').waitFor();
    await pc.getByRole('radio', { name: 'Todos os caixas' }).click(); await pc.locator('tbody tr').nth(1).waitFor(); ok('histórico de caixas: 1 aberto e 1 fechado', (await pc.getByText('Aberto agora').count()) === 1);
    await vai(pc, 'ajustes'); await bt(pc, /^Registro/).click(); await pc.getByText('Venda cancelada').first().waitFor(); ok('registro mostra quem autorizou', (await pc.locator('.registro').innerText()).includes('autorizado por Ana Lima')); await foto(pc, 'pc-registro');

    // --- bloqueio por ficar parado e uma janela por vez
    await no(pc, "async (x, s) => { await s.gravar('loja_salvar', { config: { bloqueio_min: 0.05 } }); }"); await pc.getByText('Bloqueado por ficar parado').waitFor({ timeout: 9000 }); ok('bloqueia depois do tempo parado', true);
    const outra = vigia(await cPc.newPage(), 'pc2'); await outra.goto(S); await pc.getByText('aberto em outra janela').waitFor(); ok('uma janela por vez', true);
    assert.deepEqual(erros, [], 'erros no console'); console.log(`Loja: ${n} verificações OK`);
  } catch (e) { console.log('FALHOU depois de', n, '->', e.message.split('\n').slice(0, 6).join(' | ').slice(0, 700), (e.stack.match(/loja\.cjs:\d+/) || [])[0]); console.log(erros.slice(0, 5)); await pc.screenshot({ path: (PDV_FOTOS || '/tmp') + '/falha-pc.png' }).catch(() => {}); await cel.screenshot({ path: (PDV_FOTOS || '/tmp') + '/falha-cel.png' }).catch(() => {}); process.exitCode = 1; }
  await b.close();
})();
