import { html, useState, useEffect, E, mudar, brl, qtd, r2, soma, uuid, aviso, admin, tentar, perguntar, FORMAS, quando, dia, hora, ir, plural, local as noPc } from '../base.js';
import { Icone, Modal, Campo, Texto, Quantidade, Vazio, Selo, Botao, Lista, Titulo, Periodo, usePeriodo, useConsulta, Espera, Escolha, Chave, Etiqueta, Busca } from '../ui.js';
import { gravar, listaPedidos, caixaAtual, consultar } from '../sessao.js';
import { liberar, trocar, novo, atual, admins } from '../carrinho.js';
import { todos } from '../banco.js';
import { imprimirRecibo, mandar, textoRecibo } from '../recibo.js';
import { Pedidos } from './vender.js';

export function Historico() {
  const [per, setPer] = usePeriodo('hoje'), [f, setF] = useState({ status: '', usuario: '', forma: '', busca: '' }), [busca, setBusca] = useState(''), [ver, setVer] = useState(null), [ped, setPed] = useState(false), [mais, setMais] = useState([]);
  useEffect(() => { const t = setTimeout(() => setF(x => ({ ...x, busca })), 350); return () => clearTimeout(t); }, [busca]);
  const filtro = { de: per.de, ate: per.ate, ...Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v || null])) };
  const q = useConsulta('pdv_vendas', { f: filtro }), pedidos = listaPedidos(), presas = E.fila.filter(x => x.op.tipo === 'venda');
  useEffect(() => setMais([]), [JSON.stringify(filtro)]);
  const s = (k, r, op) => html`<select aria-label=${r} value=${f[k]} onChange=${e => setF({ ...f, [k]: e.target.value })}><option value="">${r}</option>${op.map(([v, t]) => html`<option value=${v}>${t}</option>`)}</select>`;
  return html`<${Titulo} t="Histórico"><${Botao} n="pausa" onClick=${() => setPed(true)}>Pedidos em aberto${pedidos.length ? ` (${pedidos.length})` : ''}<//><//>
    <div class="filtros"><${Busca} v=${busca} mudar=${setBusca} dica="Número, cliente ou produto"/><${Periodo} v=${per} mudar=${setPer}/>${s('forma', 'Todas as formas', Object.entries(FORMAS))}${s('status', 'Todas as vendas', [['concluida', 'Concluídas'], ['cancelada', 'Canceladas']])}${s('usuario', 'Todas as pessoas', E.usuarios.map(u => [u.id, u.nome]))}</div>
    ${presas.length > 0 && html`<h2>Neste aparelho, esperando envio</h2><${Lista} linhas=${presas.map(x => ({ ...x.op.dados, quando: x.op.quando, id: x.op.dados.id }))} abrir=${v => setVer({ id: v.id, local: true })} colunas=${[{ t: 'Venda', v: v => v.numero }, { t: 'Quando', v: v => quando(v.quando) }, { t: 'Total', num: 1, v: v => brl(v.total) }]} cartao=${v => html`<div class="entre"><strong>${v.numero}</strong><b>${brl(v.total)}</b></div><p>${quando(v.quando)}</p>`}/>`}
    <${Espera} q=${q}>${d => { const l = [...d.itens, ...mais], val = l.filter(v => v.status === 'concluida'); return html`${admin() && l.length > 0 && html`<p class="nota">${d.itens.length === 60 ? l.length + '+ vendas' : plural(l.length, 'venda', 'vendas')} na lista, ${brl(soma(val, v => v.total - v.devolvido))} sem as canceladas e devolvidas.</p>`}<${Lista} passo=${400} linhas=${l} abrir=${setVer} vazio=${html`<${Vazio} icone="historico" titulo="Nenhuma venda encontrada" texto="Mude o período ou os filtros."/>`}
      colunas=${[{ t: 'Venda', v: v => html`<b>${v.numero}</b>` }, { t: 'Quando', v: v => quando(v.quando) }, { t: 'Cliente', v: v => v.cliente || v.nome || '' }, { t: 'Vendedor', v: v => v.vendedor }, { t: 'Pagamento', v: v => (v.formas || []).map(x => FORMAS[x]).join(' + ') }, { t: '', v: Situacao }, { t: 'Total', num: 1, v: v => html`<b class=${v.status === 'cancelada' ? 'riscado' : ''}>${brl(v.total)}</b>` }]}
      cartao=${v => html`<div class="entre"><strong>${v.numero}${v.cliente ? ', ' + v.cliente : ''}</strong><b class=${v.status === 'cancelada' ? 'riscado' : ''}>${brl(v.total)}</b></div><div class="entre"><p>${quando(v.quando)}, ${v.vendedor}. ${(v.formas || []).map(x => FORMAS[x]).join(' + ')}</p>${Situacao(v)}</div>`}/>
      ${(mais.length ? mais.length % 60 === 0 : d.itens.length === 60) && html`<button type="button" class="botao largo" onClick=${async () => { const r = await tentar(() => consultar('pdv_vendas', { f: { ...filtro, antes: l.at(-1).quando } })); if (r) { if (!r.itens.length) aviso('Não há mais vendas neste período.'); setMais([...mais, ...r.itens]); } }}>Mostrar vendas mais antigas</button>`}`; }}<//>
    ${ver && html`<${VerVenda} id=${ver.id} local=${ver.local} fechar=${() => setVer(null)}/>`}${ped && html`<${Pedidos} pedidos=${pedidos} fechar=${() => setPed(false)} aoAbrir=${() => { setPed(false); ir('vender'); }}/>`}`;
}
export const Situacao = v => (v.status === 'cancelada' ? html`<${Selo} tipo="ruim">Cancelada<//>` : v.devolvido > 0 ? html`<${Selo} tipo="alerta">Devolução ${brl(v.devolvido)}<//>` : v.entrega ? html`<${Selo}>Entrega<//>` : '');

export function VerVenda({ id, local, fechar }) {
  const q = useConsulta('pdv_venda', local ? null : { p_id: id }), [guardada, setG] = useState(null), [dev, setDev] = useState(false);
  useEffect(() => { todos('vendas').then(l => setG(l.find(v => v.id === id))); }, [id]);
  const v = q.dados || (local || q.erro ? guardada : null);
  if (!v) return html`<${Modal} titulo="Venda" aoFechar=${fechar}><${Espera} q=${q}>${() => ''}<//><//>`;
  const cancelar = async () => {
    const motivo = await perguntar({ titulo: `Cancelar a venda ${v.numero}?`, texto: 'O estoque volta e o valor sai do caixa. O registro continua no histórico.', motivo: 'Motivo do cancelamento', botao: 'Cancelar venda', nao: 'Manter venda', perigo: true });
    if (!motivo) return;
    const op = uuid(), l = admin() ? {} : await liberar(op, [`Cancelar a venda ${v.numero} de ${brl(v.total)}: ${motivo}`]);
    if (l !== false && (await tentar(() => gravar('venda_cancelar', { id: v.id, motivo, caixa_id: E.caixaId }, { op, ...l }), 'Venda cancelada'))) q.recarregar();
  };
  const pode = q.dados && v.status === 'concluida';
  return html`<${Modal} titulo=${'Venda ' + v.numero} aoFechar=${fechar} rodape=${html`<${Botao} n="imprimir" onClick=${() => imprimirRecibo(v)}>Imprimir<//><${Botao} n="enviar" onClick=${() => mandar(textoRecibo(v), v.cliente_telefone)}>Mandar<//>${pode && html`<${Botao} n="desfazer" onClick=${() => setDev(true)}>Trocar ou devolver<//>${!v.devolucoes.length && html`<${Botao} tipo="perigo" onClick=${cancelar}>Cancelar<//>`}`}`}>
    ${v.status === 'cancelada' && html`<p class="nota alerta"><${Icone} n="alerta" t="18"/>Cancelada por ${v.cancelada_por_nome} (${quando(v.cancelada_em)}). Motivo: ${v.cancelada_motivo}</p>`}${!q.dados && html`<p class="nota">${local ? 'Ainda não enviada.' : 'Sem conexão agora.'} Para cancelar ou devolver, espere a ${noPc ? 'conexão com o PC da loja' : 'internet'} voltar.</p>`}
    <dl class="ficha"><div><dt>Quando</dt><dd>${dia(v.quando)} às ${hora(v.quando)}</dd></div><div><dt>Vendedor</dt><dd>${v.vendedor}${v.usuario !== v.vendedor ? ` (registrada por ${v.usuario})` : ''}</dd></div>${v.cliente && html`<div><dt>Cliente</dt><dd>${v.cliente}</dd></div>`}${v.aparelho && html`<div><dt>Aparelho</dt><dd>${v.aparelho}${v.caixa_numero ? ', caixa ' + v.caixa_numero : ''}</dd></div>`}${v.autorizado_nome && html`<div><dt>Autorizado por</dt><dd>${v.autorizado_nome}</dd></div>`}${v.entrega && html`<div><dt>Entrega</dt><dd>${[v.entrega.nome, v.entrega.endereco, v.entrega.telefone].filter(Boolean).join(', ')}</dd></div>`}${v.observacao && html`<div><dt>Observação</dt><dd>${v.observacao}</dd></div>`}</dl>
    <ul class="linhas">${v.itens.map(i => html`<li><span><strong>${i.nome}</strong><small>${qtd(i.qtd)} × ${brl(i.preco)}${i.devolvido > 0 ? `, devolvido ${qtd(i.devolvido)}` : ''}</small></span><b>${brl(i.total ?? i.qtd * i.preco)}</b></li>`)}</ul>
    <table class="simples"><tbody>${v.desconto > 0 && html`<tr><td>Desconto</td><td class="num">-${brl(v.desconto)}</td></tr>`}${v.taxa_entrega > 0 && html`<tr><td>Taxa de entrega</td><td class="num">${brl(v.taxa_entrega)}</td></tr>`}<tr class="forte"><td>Total</td><td class="num">${brl(v.total)}</td></tr>${v.pagamentos.map(p => html`<tr><td>${FORMAS[p.forma]}</td><td class="num">${brl(p.valor)}</td></tr>`)}${v.troco > 0 && html`<tr><td>Troco</td><td class="num">${brl(v.troco)}</td></tr>`}
      ${admin() && v.itens[0]?.custo !== undefined && html`<tr><td>Lucro bruto</td><td class="num">${brl(v.total - v.taxa_entrega - soma(v.itens, i => i.custo * i.qtd))}</td></tr>`}</tbody></table>
    ${v.devolucoes?.map(d => html`<p class="nota">${d.destino === 'troca' ? 'Troca' : 'Devolução'} de ${brl(d.valor)} ${quando(d.quando).toLowerCase()}, por ${d.usuario}: ${d.motivo}</p>`)}
    ${dev && html`<${Devolver} v=${v} fechar=${ok => { setDev(false); if (ok) q.recarregar(); }} sair=${fechar}/>`}<//>`;
}
function Devolver({ v, fechar, sair }) {
  const [q, setQ] = useState({}), [destino, setDestino] = useState('troca'), [volta, setVolta] = useState(true), [motivo, setMotivo] = useState(''), [indo, setIndo] = useState(false);
  const k = v.subtotal > 0 ? (v.total - v.taxa_entrega) / v.subtotal : 1, itens = v.itens.filter(i => i.qtd - i.devolvido > 0), valor = soma(itens, i => r2(i.total * ((q[i.id] || 0) / i.qtd) * k));
  const destinos = { troca: 'Trocar por outro', dinheiro: 'Dinheiro', pix: 'Pix', ...(v.cliente_id && { cliente: 'Crédito do cliente' }) };
  const f = async e => {
    e.preventDefault();
    const l = Object.entries(q).filter(([, n]) => n > 0).map(([item_id, n]) => ({ item_id, qtd: n }));
    if (!l.length) return aviso('Escolha o que está voltando.', 'erro'); if (!motivo.trim()) return aviso('Escreva o motivo.', 'erro');
    if (['dinheiro', 'pix'].includes(destino) && !caixaAtual()) return aviso('Abra um caixa neste aparelho para devolver o dinheiro.', 'erro');
    if (destino === 'troca' && atual().itens.length && !(await perguntar({ titulo: 'Trocar a venda atual?', texto: 'Há itens no carrinho. A troca começa uma venda nova.', botao: 'Continuar', perigo: true }))) return;
    const op = uuid(), id = uuid(), lib = admin() ? {} : await liberar(op, [`Devolver ${brl(valor)} da venda ${v.numero}: ${motivo}`]);
    if (lib === false) return;
    setIndo(true);
    const r = await tentar(() => gravar('venda_devolver', { id, venda_id: v.id, itens: l, destino, motivo, volta_estoque: volta, caixa_id: E.caixaId }, { op, ...lib }), destino === 'troca' ? 'Agora escolha os novos produtos' : 'Devolução registrada');
    setIndo(false);
    if (!r) return;
    if (destino === 'troca') { await trocar({ ...novo(), cliente_id: v.cliente_id, troca: { id, valor: r.valor } }); fechar(true); sair(); ir('vender'); } else fechar(true);
  };
  return html`<${Modal} titulo="Trocar ou devolver" aoFechar=${() => fechar()}><form onSubmit=${f}><p>O que está voltando?</p><ul class="linhas">${itens.map(i => { const max = r2(i.qtd - i.devolvido); return html`<li><span><strong>${i.nome}</strong><small>até ${qtd(max)}</small></span><div class="passo"><button type="button" aria-label="Menos" onClick=${() => setQ({ ...q, [i.id]: Math.max(0, r2((q[i.id] || 0) - 1)) })}><${Icone} n="menos" t="18"/></button><span>${qtd(q[i.id] || 0)}</span><button type="button" aria-label=${'Devolver um ' + i.nome} onClick=${() => setQ({ ...q, [i.id]: Math.min(max, r2((q[i.id] || 0) + 1)) })}><${Icone} n="mais" t="18"/></button></div></li>`; })}</ul>
    <${Campo} rotulo="O cliente recebe"><${Escolha} rotulo="O cliente recebe" v=${destino} mudar=${setDestino} opcoes=${destinos}/><//><${Chave} v=${volta} mudar=${setVolta} rotulo="Os produtos voltam para o estoque" dica="Desligue se estiverem estragados."/><${Campo} rotulo="Motivo"><${Texto} v=${motivo} mudar=${setMotivo}/><//>
    <div class="linha-total"><span>Valor</span><${Etiqueta} v=${valor}/></div><button class="botao principal largo grande" disabled=${indo}>${destino === 'troca' ? 'Fazer a troca' : 'Registrar devolução'}</button></form><//>`;
}
