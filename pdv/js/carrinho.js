// Regras do carrinho. Cada mudança é gravada no aparelho na mesma hora.
import { E, mudar, r2, uuid, soma, brl, qtd, pct, aviso, perguntar, admin, cfg } from './base.js';
import { guardar } from './banco.js';
import { consumo, estoqueDe, cliente, enfileirar } from './sessao.js';

export const novo = () => ({ id: uuid(), op: uuid(), itens: [], desconto: null, observacao: '', cliente_id: null, vendedor_id: null, entrega: null, nome: '', troca: null, numero: null });
export const atual = () => E.carrinho || novo();
export function trocar(c) { mudar({ carrinho: c }); return guardar('carrinho:' + E.eu.id, c).catch(() => aviso('Não consegui guardar o carrinho neste aparelho. Verifique o espaço livre.', 'erro')); }
export function mexer(f) { const c = structuredClone(atual()); f(c); c.autorizacao = null; return trocar(c); }

export function contas(c = atual()) {
  const subtotal = soma(c.itens, i => r2(i.qtd * i.preco));
  const desconto = c.desconto ? Math.min(subtotal, r2(c.desconto.tipo === 'pct' ? (subtotal * c.desconto.v) / 100 : c.desconto.v)) : 0;
  const taxa = c.entrega ? r2(c.entrega.taxa || 0) : 0;
  return { subtotal, desconto, taxa, total: r2(subtotal - desconto + taxa), pecas: c.itens.reduce((s, i) => s + (Number.isInteger(i.qtd) ? i.qtd : 1), 0) };
}
export function adicionar(p, q = 1) {
  if (!p.ativo) return aviso(`${p.nome} está arquivado.`, 'erro');
  mexer(c => {
    const i = c.itens.find(x => x.produto_id === p.id && x.preco === Number(p.preco));
    if (i) i.qtd = r2(i.qtd + q); else c.itens.push({ k: uuid(), produto_id: p.id, nome: p.nome, qtd: q, preco: Number(p.preco), tabela: Number(p.preco) });
  });
  const e = estoqueDe(p), n = atual().itens.filter(x => x.produto_id === p.id).reduce((s, x) => s + x.qtd, 0);
  if (e !== null && n > e) aviso(`${p.nome}: há ${qtd(Math.max(0, e))} em estoque.`, 'alerta');
}
export const mudarQtd = (k, q) => mexer(c => { const i = c.itens.find(x => x.k === k); if (q > 0) i.qtd = q; else c.itens = c.itens.filter(x => x.k !== k); });

/** O que foge da regra nesta venda. */
export function motivos(c, fiado = 0) {
  const m = [], v = contas(c);
  consumo(c.itens).forEach((q, id) => { const p = E.produtos.get(id), s = estoqueDe(p); if (s - q < -0.0005) m.push(`Estoque de ${p.nome} vai ficar negativo (${qtd(s - q)}).`); });
  if (!admin()) {
    const max = Number(cfg('desconto_max', 10));
    if (v.desconto > r2((v.subtotal * max) / 100)) m.push(`Desconto de ${brl(v.desconto)} (${pct((v.desconto / v.subtotal) * 100)}). O limite é ${pct(max)}.`);
    c.itens.filter(i => i.preco !== i.tabela).forEach(i => m.push(`${i.nome}: preço mudou de ${brl(i.tabela)} para ${brl(i.preco)}.`));
  }
  if (fiado > 0) { const cl = cliente(c.cliente_id); if (cl && cl.saldo + fiado > Number(cl.limite)) m.push(`${cl.nome} vai dever ${brl(cl.saldo + fiado)}. O limite é ${brl(cl.limite)}.`); }
  return m;
}
export const admins = () => E.usuarios.filter(u => u.papel === 'admin' && u.ativo !== false);
/** Mostra o aviso; vendedor precisa do PIN do Admin. Devolve false se desistiu. */
export async function liberar(op, lista) {
  if (!lista.length) return {};
  if (admin()) return (await perguntar({ titulo: 'Confira antes de continuar', motivos: lista, botao: 'Continuar assim' })) ? {} : false;
  const a = await perguntar({ pin: true, op, motivos: lista, admins: admins() });
  return a ? { autorizacao: a } : false;
}
const proximo = () => `${E.aparelho.numero}-${String(E.seq + 1).padStart(4, '0')}`;

export async function concluir(c, pagamentos, troco, autorizacao) {
  const v = contas(c), numero = c.numero || proximo(), seq = c.numero ? E.seq : E.seq + 1;
  const dados = {
    id: c.id, numero, nome: c.nome || null, caixa_id: E.caixaId, cliente_id: c.cliente_id, vendedor_id: c.vendedor_id || E.eu.id, observacao: c.observacao || null,
    itens: c.itens.map(({ produto_id, nome, qtd: q, preco }) => ({ produto_id, nome, qtd: q, preco, desconto: 0 })), desconto: v.desconto, taxa_entrega: v.taxa, total: v.total, pagamentos, troco,
    entrega: c.entrega ? { nome: c.entrega.nome, telefone: c.entrega.telefone, endereco: c.entrega.endereco } : null,
  };
  const nome = id => E.usuarios.find(u => u.id === id)?.nome;
  const recibo = { ...dados, subtotal: v.subtotal, quando: new Date().toISOString(), usuario_id: E.eu.id, usuario: E.eu.nome, vendedor: nome(dados.vendedor_id), cliente: cliente(c.cliente_id)?.nome, status: 'concluida', enviada: false };
  await enfileirar('venda', dados, { op: c.op, autorizacao, junto: (k, vendas) => { vendas.put(recibo); k.put(seq, 'seq'); k.delete('carrinho:' + E.eu.id); } });
  mudar({ seq, carrinho: null });
  return recibo;
}
export async function guardarPedido(c, nome) {
  const numero = c.numero || proximo(), seq = c.numero ? E.seq : E.seq + 1, v = contas(c), carrinho = { ...c, nome, numero, autorizacao: null };
  await enfileirar('pedido_salvar', { id: c.id, numero, nome, cliente_id: c.cliente_id, vendedor_id: c.vendedor_id, total: v.total, carrinho }, { junto: k => { k.put(seq, 'seq'); k.delete('carrinho:' + E.eu.id); } });
  mudar({ seq, carrinho: null });
}
