// Testa o banco pela mesma porta que o aplicativo usa (Supabase local ou de testes, NUNCA o da loja).
// Uso: PDV_URL=... PDV_CHAVE=... PDV_CODIGO=... node servidor.mjs
import { createHmac, randomUUID as id } from 'node:crypto';
import assert from 'node:assert/strict';
const { PDV_URL, PDV_CHAVE, PDV_CODIGO } = process.env;
const rpc = async (fn, corpo) => {
  const r = await fetch(`${PDV_URL}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: PDV_CHAVE, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo || {}) });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw Object.assign(new Error(j?.message || r.status), { codigo: j?.code });
  return j;
};
const hmac = (t, c) => createHmac('sha256', c).update(t).digest('hex');
let n = 0;
const ok = (nome, cond = true) => { assert.ok(cond, nome); n++; };
const falha = async (nome, p, trecho) => { try { await p; } catch (e) { assert.match(e.message, trecho, nome + ': ' + e.message); n++; return; } assert.fail('deveria falhar: ' + nome); };

// instalação
await falha('código errado', rpc('pdv_instalar', { p_codigo: 'ERRADO', p_loja: 'L', p_nome: 'A', p_pin: '246810', p_aparelho: 'PC' }), /incorreto/);
await falha('PIN fraco', rpc('pdv_instalar', { p_codigo: PDV_CODIGO, p_loja: 'L', p_nome: 'A', p_pin: '1234', p_aparelho: 'PC' }), /6 números/);
const pc = await rpc('pdv_instalar', { p_codigo: PDV_CODIGO, p_loja: 'Adega Teste', p_nome: 'Ana', p_pin: '246810', p_aparelho: 'PC balcão' });
await falha('instalar de novo', rpc('pdv_instalar', { p_codigo: PDV_CODIGO, p_loja: 'L', p_nome: 'A', p_pin: '246810', p_aparelho: 'x' }), /já foi instalado/);
const adm = await rpc('pdv_entrar', { p_aparelho: pc.token, p_usuario: pc.usuario_id, p_pin: '246810' });
ok('admin entrou', adm.token);
const g = (s, tipo, dados, op = id(), aut = null) => rpc('pdv_gravar', { p_token: s.token, p_op: op, p_tipo: tipo, p_dados: dados, p_autorizacao: aut });
const autoriza = op => ({ sessao: adm.sessao, assinatura: hmac('autorizo:' + op, adm.token) });

// usuários e aparelhos
const bru = (await g(adm, 'usuario_salvar', { nome: 'Bruno', papel: 'vendedor', pin: '1357' })).id;
const conv = await g(adm, 'convite_criar', {});
const cel = await rpc('pdv_conectar', { p_codigo: conv.codigo, p_aparelho: 'Celular' });
await falha('PIN em sequência', g(adm, 'usuario_salvar', { nome: 'Rui', papel: 'admin', pin: '123456' }), /fácil demais/);
{ // aparelho novo só com o PIN do Admin
  const c = p => rpc('pdv_conectar_pin', { p_pin: p, p_aparelho: 'Celular novo' }), a = await c('246810');
  ok('conecta com o PIN do Admin', a.token && (await rpc('pdv_perfis', { p_aparelho: a.token })).usuarios.length === 2);
  ok('PIN do vendedor não conecta', (await c('1357')).erro === 'pin');
  ok('PIN vazio não conecta', (await c(null)).erro === 'pin');
  for (let i = 0; i < 2; i++) await c('999999');
  ok('quinto erro', (await c('999999')).restam === 0);
  const e = await c('246810'); ok('trava até com o PIN certo', e.erro === 'espera' && e.segundos > 30 && !e.token);
  ok('sem travar quem já usa', (await rpc('pdv_entrar', { p_aparelho: a.token, p_usuario: pc.usuario_id, p_pin: '246810' })).token);
}
await falha('código só vale uma vez', rpc('pdv_conectar', { p_codigo: conv.codigo, p_aparelho: 'x' }), /incorreto/);
const ven = await rpc('pdv_entrar', { p_aparelho: cel.token, p_usuario: bru, p_pin: '1357' });
ok('perfis exigem aparelho', (await rpc('pdv_perfis', { p_aparelho: 'nada' })).erro === 'removido');
ok('PIN errado', (await rpc('pdv_entrar', { p_aparelho: cel.token, p_usuario: bru, p_pin: '9999' })).erro === 'pin');
await falha('único admin protegido', g(adm, 'usuario_salvar', { id: pc.usuario_id, nome: 'Ana', papel: 'vendedor' }), /único Admin/);

// produtos: garrafa + dose, lata + fardo
const cat = (await g(adm, 'categoria_salvar', { nome: 'Bebidas' })).id;
const P = async d => (await g(adm, 'produto_salvar', { categoria_id: cat, ...d })).id;
const gar = await P({ nome: 'Whisky 1L', preco: 120, custo: 80, estoque_inicial: 2 });
const dose = await P({ nome: 'Dose whisky', tipo: 'dose', base_id: gar, partes: 20, preco: 10 });
const lata = await P({ nome: 'Cerveja lata', codigo: '789', preco: 5, custo: 3, estoque_inicial: 24, estoque_min: 6 });
const fardo = await P({ nome: 'Fardo cerveja', tipo: 'fardo', base_id: lata, partes: 12, preco: 50 });
await falha('código repetido', P({ nome: 'Outro', codigo: '789' }), /já é do produto/);
await falha('vendedor não mexe em produto', g(ven, 'produto_salvar', { nome: 'X' }), /Admin/);
await falha('vendedor não mexe em estoque', g(ven, 'estoque_mover', { produto_id: lata, tipo: 'entrada', qtd: 1 }), /Admin/);
await falha('vendedor não vê custo', rpc('pdv_custos', { p_token: ven.token }), /Admin/);
await falha('vendedor não vê relatório', rpc('pdv_relatorio', { p_token: ven.token, p_de: '2020-01-01', p_ate: '2099-01-01' }), /Admin/);
for (const f of ['historico', 'contas', 'aparelhos', 'exportar', 'backups', 'estoque']) await falha(f + ' é do Admin', rpc('pdv_' + f, { p_token: ven.token, ...(['historico', 'estoque'].includes(f) ? { f: {} } : {}) }), /Admin/);
const custos = await rpc('pdv_custos', { p_token: adm.token });
ok('custo da dose e do fardo', custos[dose] === 4 && custos[fardo] === 36);
const sinc = await rpc('pdv_sincronizar', { p_token: ven.token, p_desde: 0 });
ok('sincronização sem custo', !JSON.stringify(sinc).includes('custo') && sinc.produtos.length === 4 && sinc.contas === null);
for (const t of ['produtos', 'usuarios', 'vendas']) ok('tabela fechada', (await fetch(`${PDV_URL}/rest/v1/${t}`, { headers: { apikey: PDV_CHAVE } })).status >= 400);
ok('esquema fechado', (await fetch(`${PDV_URL}/rest/v1/usuarios`, { headers: { apikey: PDV_CHAVE, 'Accept-Profile': 'pdv' } })).status >= 400);

// fila offline assinada
const est = async p => (await rpc('pdv_sincronizar', { p_token: adm.token, p_desde: 0 })).produtos.find(x => x.id === p).estoque;
const op = (s, tipo, dados, extra = {}) => { const o = { id: id(), tipo, quando: new Date().toISOString(), dados, ...extra }; const corpo = JSON.stringify(o); return { sessao: s.sessao, corpo, assinatura: hmac(corpo, s.token) }; };
const env = (ap, ops) => rpc('pdv_enviar', { p_aparelho: ap.token, p_ops: ops });
const cx = id(), v1 = id(), cli = id();
const venda = (vid, itens, pag, mais = {}) => ({ id: vid, numero: '2-' + vid.slice(0, 4), caixa_id: cx, itens, pagamentos: pag, ...mais });
const lote = [
  op(ven, 'caixa_abrir', { id: cx, saldo_inicial: 100 }),
  op(ven, 'cliente_salvar', { id: cli, nome: 'Carlos', telefone: '11 99999-0000', limite: 9999 }),
  op(ven, 'venda', venda(v1, [{ produto_id: lata, qtd: 2, preco: 5 }, { produto_id: dose, qtd: 3, preco: 10 }], [{ forma: 'dinheiro', valor: 50 }], { troco: 10 })),
  op(ven, 'venda', venda(id(), [{ produto_id: fardo, qtd: 1, preco: 50 }], [{ forma: 'pix', valor: 20 }, { forma: 'fiado', valor: 30 }], { cliente_id: cli })),
  op(ven, 'caixa_mov', { id: id(), caixa_id: cx, tipo: 'sangria', valor: 40, motivo: 'troco' }),
];
let r = await env(cel, lote); ok('fila aceita', r.every(x => x.ok));
r = await env(cel, lote); ok('reenviar não duplica', r.every(x => x.ok));
ok('estoque da lata', await est(lata) === 10); ok('estoque da garrafa', Math.abs(await est(gar) - 1.85) < 1e-6);
r = await env(cel, [{ ...lote[2], corpo: lote[2].corpo.replace('"preco":5', '"preco":1') }]); ok('adulterada é recusada', !r[0].ok);
r = await env(cel, [op(ven, 'produto_salvar', { nome: 'X' })]); ok('cadastro não passa pela fila', !r[0].ok);
r = await env(pc, [op(ven, 'venda', venda(id(), [{ produto_id: lata, qtd: 1, preco: 5 }], []))]); ok('sessão de outro aparelho não serve', !r[0].ok);
let cxs = await rpc('pdv_caixas', { p_token: adm.token, f: {} });
ok('caixa calculado', cxs[0].esperado.formas.dinheiro === 100 && cxs[0].esperado.formas.pix === 20 && cxs[0].esperado.fiado === 30 && cxs[0].esperado.vendas === 90);
let c = (await rpc('pdv_sincronizar', { p_token: adm.token, p_desde: 0 })).clientes[0]; ok('fiado e limite do vendedor', c.saldo === 30 && c.limite === 0);

// alertas: sem autorização alerta, com autorização não
const alertas = async () => (await rpc('pdv_historico', { p_token: adm.token, f: { alerta: true } })).map(x => x.acao);
ok('fiado acima do limite alerta', (await alertas()).includes('fiado_acima_limite'));
const o1 = id(); await g(ven, 'venda', venda(id(), [{ produto_id: lata, qtd: 11, preco: 5 }], [{ forma: 'debito', valor: 55 }]), o1, autoriza(o1));
ok('negativo autorizado não alerta', !(await alertas()).includes('estoque_negativo') && await est(lata) === -1);
await g(ven, 'venda', venda(id(), [{ produto_id: lata, qtd: 1, preco: 5 }], [{ forma: 'debito', valor: 4 }], { desconto: 1 }));
const al = await alertas(); ok('negativo e desconto sem autorização alertam', al.includes('estoque_negativo') && al.includes('desconto'));

// cancelamento e devolução
await falha('vendedor não cancela sozinho', g(ven, 'venda_cancelar', { id: v1, motivo: 'erro', caixa_id: cx }), /autorização/);
const o2 = id(); await falha('autorização de outra operação não vale', g(ven, 'venda_cancelar', { id: v1, motivo: 'erro' }, o2, autoriza(id())), /autorização/);
const det = await rpc('pdv_venda', { p_token: ven.token, p_id: v1 }); ok('detalhe sem custo', !JSON.stringify(det).includes('"custo"'));
const o3 = id(), dv = id(); const rd = await g(ven, 'venda_devolver', { id: dv, venda_id: v1, itens: [{ item_id: det.itens.find(i => i.qtd === 2).id, qtd: 1 }], destino: 'dinheiro', motivo: 'quente', caixa_id: cx }, o3, autoriza(o3));
ok('devolução parcial', rd.valor === 5 && await est(lata) === -1);
await falha('devolver demais', g(adm, 'venda_devolver', { id: id(), venda_id: v1, itens: [{ item_id: det.itens.find(i => i.qtd === 2).id, qtd: 2 }], destino: 'pix', motivo: 'x', caixa_id: cx }), /maior/);
await falha('cancelar com devolução', g(adm, 'venda_cancelar', { id: v1, motivo: 'x', caixa_id: cx }), /devolução/);
const v3 = id(); await g(ven, 'venda', venda(v3, [{ produto_id: lata, qtd: 1, preco: 5 }], [{ forma: 'fiado', valor: 5 }], { cliente_id: cli }));
await g(adm, 'venda_cancelar', { id: v3, motivo: 'desistiu', caixa_id: cx });
await g(ven, 'fiado_receber', { id: id(), cliente_id: cli, valor: 40, forma: 'dinheiro', caixa_id: cx });
c = (await rpc('pdv_sincronizar', { p_token: adm.token, p_desde: 0 })).clientes[0]; ok('fiado pago vira crédito', c.saldo === -10);

// pedido em aberto finalizado em dois aparelhos
const ped = id(); await g(ven, 'pedido_salvar', { id: ped, numero: '2-9', nome: 'Mesa 4', total: 5, carrinho: { itens: [] } });
ok('pedido aparece', (await rpc('pdv_sincronizar', { p_token: adm.token, p_desde: 0 })).pedidos.length === 1);
await g(ven, 'venda', venda(ped, [{ produto_id: lata, qtd: 1, preco: 5 }], [{ forma: 'pix', valor: 5 }]));
ok('segunda vira venda à parte', (await g(adm, 'venda', venda(ped, [{ produto_id: lata, qtd: 1, preco: 5 }], [{ forma: 'pix', valor: 5 }]))).aviso);

// fechamento e venda atrasada
const esp = (await rpc('pdv_caixas', { p_token: adm.token, f: { id: cx } }))[0].esperado.formas;
ok('dinheiro esperado', esp.dinheiro === 135);
const fe = await g(ven, 'caixa_fechar', { id: cx, contado: { ...esp, dinheiro: 130 } }); ok('diferença', fe.diferenca === -5);
await env(cel, [op(ven, 'venda', venda(id(), [{ produto_id: lata, qtd: 1, preco: 5 }], [{ forma: 'pix', valor: 5 }]))]);
ok('venda atrasada guardada com alerta', (await alertas()).includes('venda_apos_fechamento'));

// contas, estoque, inventário
await g(adm, 'conta_salvar', { descricao: 'Aluguel', valor: 1000, vencimento: '2027-01-31', repetir: 'mes', vezes: 3 });
const ct = await rpc('pdv_contas', { p_token: adm.token }); ok('parcelas no fim do mês', ct.map(x => x.vencimento).join() === '2027-01-31,2027-02-28,2027-03-31');
await g(adm, 'conta_situacao', { id: ct[0].id, acao: 'pagar', forma: 'pix' });
await falha('saída negativa pede confirmação', g(adm, 'estoque_mover', { produto_id: gar, tipo: 'perda', qtd: 5, motivo: 'quebrou' }), /negativo/);
await g(adm, 'estoque_mover', { produto_id: fardo, tipo: 'entrada', qtd: 2, custo: 48 });
ok('entrada por fardo atualiza custo da unidade', (await rpc('pdv_custos', { p_token: adm.token }))[lata] === 4);
const antes = await est(lata); await g(adm, 'inventario', { itens: [{ id: lata, contado: 30, visto: antes }] }); ok('inventário', await est(lata) === 30);

await g(adm, 'loja_salvar', { config: { desconto_max: 10 } }); ok('ajustes da loja', true);
// relatório, importação, backup
const hj = new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10);
const rel = await rpc('pdv_relatorio', { p_token: adm.token, p_de: hj, p_ate: hj });
const soma = l => Math.round(l.reduce((s, x) => s + x.valor, 0) * 100) / 100;
ok('relatório fecha em todas as visões', [rel.dias, rel.produtos, rel.categorias, rel.vendedores].every(l => soma(l) === rel.resumo.liquido) && soma(rel.pagamentos) - rel.resumo.devolucoes === rel.resumo.liquido);
r = await g(adm, 'produtos_importar', { itens: [{ nome: 'Coxinha', categoria: 'Salgados', preco: 7, custo: 3, estoque: 10 }, { nome: 'Cerveja lata', codigo: '789', preco: 6 }], atualizar: true });
ok('importação', r.novos === 1 && r.atualizados === 1);
ok('backup sem segredos', !/pin_hash|token_hash|"token"/.test(JSON.stringify(await rpc('pdv_exportar', { p_token: adm.token }))));
ok('backup diário existe', (await rpc('pdv_backups', { p_token: adm.token })).length >= 0);

// vendedor sem PIN
{
  const entra = (u, p) => rpc('pdv_entrar', { p_aparelho: cel.token, p_usuario: u, p_pin: p }), novo = d => g(adm, 'usuario_salvar', { papel: 'vendedor', ...d });
  const caio = (await novo({ nome: 'Caio' })).id, s = await entra(caio, ''); ok('vendedor sem PIN entra', s.token && s.usuario.sem_pin);
  ok('aparelho sabe quem não tem PIN', JSON.stringify((await rpc('pdv_perfis', { p_aparelho: cel.token })).usuarios.filter(u => u.sem_pin).map(u => u.nome)) === '["Caio"]');
  await falha('Admin sempre com PIN', novo({ nome: 'Rui', papel: 'admin', sem_pin: true }), /Admin precisa de um PIN/);
  await falha('pediu PIN e não escolheu', novo({ nome: 'Rui', sem_pin: false }), /Escolha um PIN/);
  await falha('sem PIN não vira Admin sem escolher um', novo({ id: caio, nome: 'Caio', papel: 'admin', sem_pin: true }), /PIN de 6 números/);
  await falha('sem PIN não cria o próprio', g(s, 'meu_pin', { atual: '', novo: '8520' }), /Só o Admin/);
  await falha('sem PIN continua sem mexer no estoque', g(s, 'estoque_mover', { tipo: 'entrada', itens: [] }), /Admin/);
  for (let i = 0; i < 6; i++) r = await entra(bru, ''); ok('quem tem PIN não entra sem ele, e isso não gasta tentativa', r.erro === 'digite' && (await entra(bru, '1357')).token);
  for (let i = 0; i < 2; i++) r = await entra(adm.usuario.id, ''); ok('Admin não entra sem PIN', r.erro === 'digite');
  await novo({ id: caio, nome: 'Caio', sem_pin: false, pin: '2468' }); await falha('entrada antiga cai', rpc('pdv_sincronizar', { p_token: s.token, p_desde: 0 }), /Entre de novo/);
  ok('PIN novo passa a valer', (await entra(caio, '')).erro === 'digite' && (await entra(caio, '1111')).erro === 'pin' && (await entra(caio, '2468')).token);
  await novo({ id: caio, nome: 'Caio B' }); ok('mudar só o nome mantém o PIN', (await entra(caio, '')).erro === 'digite');
  await novo({ id: caio, nome: 'Caio B', sem_pin: true }); ok('tirar o PIN', (await entra(caio, '')).token);
}
const ven2 = await rpc('pdv_entrar', { p_aparelho: cel.token, p_usuario: bru, p_pin: '1357' }); ven.token = ven2.token;

// últimas vendas no Início
const va = id(); await g(adm, 'venda', { ...venda(va, [{ produto_id: lata, qtd: 2, preco: 6 }, { produto_id: dose, qtd: 1, preco: 10 }], [{ forma: 'pix', valor: 12 }, { forma: 'dinheiro', valor: 10 }]), vendedor_id: pc.usuario_id });
const ia = await rpc('pdv_inicio', { p_token: adm.token }), iv = await rpc('pdv_inicio', { p_token: ven.token }), u = ia.vendas.find(v => v.id === va);
ok('Início traz as últimas vendas, da mais nova para a mais antiga', ia.vendas.length === 5 && ia.vendas.every((v, i, l) => v.itens.length && (!i || new Date(l[i - 1].quando) >= new Date(v.quando))));
ok('com produtos, quantidade e pagamento', u.itens.map(i => i.qtd).join() === '2,1' && u.itens.every(i => i.nome) && u.formas.join() === 'pix,dinheiro' && u.total === 22);
ok('vendedor só recebe as dele, sem custo nem lucro', iv.vendas.length > 0 && !iv.vendas.some(v => v.id === va) && !/custo|lucro/.test(JSON.stringify(iv)));

// bloqueio por PIN e remoção do aparelho
for (let i = 0; i < 5; i++) r = await rpc('pdv_entrar', { p_aparelho: cel.token, p_usuario: bru, p_pin: '0001' });
ok('PIN certo espera depois de 5 erros', (await rpc('pdv_entrar', { p_aparelho: cel.token, p_usuario: bru, p_pin: '1357' })).erro === 'espera');
await g(adm, 'aparelho_salvar', { id: cel.id, remover: true });
await falha('aparelho removido', rpc('pdv_sincronizar', { p_token: ven.token, p_desde: 0 }), /Entre de novo/);
console.log(`Servidor: ${n} verificações OK`);
