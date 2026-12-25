import { html, useState, E, mudar, brl, r2, soma, aviso, uuid, tentar, admin, FORMAS, quando, hora, dia, perguntar, plural, local } from '../base.js';
import { Icone, Modal, Campo, Texto, Valor, Vazio, Etiqueta, Selo, Botao, Lista, Titulo, Periodo, usePeriodo, useConsulta, Espera, Escolha, Chave } from '../ui.js';
import { caixaAtual, enfileirar, usarCaixa } from '../sessao.js';
import { guardar } from '../banco.js';
import { imprimir } from '../recibo.js';
import { VerVenda } from './historico.js';

const quem = id => E.usuarios.find(u => u.id === id)?.nome || '';
const CEDULAS = [200, 100, 50, 20, 10, 5, 2, 1, 0.5, 0.25, 0.1, 0.05];
function Contador({ v, mudar: f }) {
  const total = soma(CEDULAS, c => c * (v[c] || 0));
  return html`<div class="cedulas">${CEDULAS.map(c => html`<label class=${c >= 2 ? 'nota-papel' : 'moeda'}><span>${brl(c)}</span><input inputmode="numeric" aria-label=${'Quantas de ' + brl(c)} value=${v[c] || ''} placeholder="0" onFocus=${e => e.target.select()} onInput=${e => f({ ...v, [c]: Number(e.target.value.replace(/\D/g, '')) || 0 })}/><small>${v[c] ? brl(c * v[c]) : ''}</small></label>`)}</div><p class="linha-total"><span>Contado em dinheiro</span><b>${brl(total)}</b></p>`;
}
const totalCedulas = v => soma(CEDULAS, c => c * (v[c] || 0));

export function AbrirCaixa({ fechar }) {
  const [v, setV] = useState(null), [contar, setContar] = useState(false), [ced, setCed] = useState({});
  const abrir = async e => {
    e.preventDefault();
    const id = uuid(), saldo = contar ? totalCedulas(ced) : v || 0;
    if (await tentar(async () => { await enfileirar('caixa_abrir', { id, saldo_inicial: saldo }, { junto: k => k.put(id, 'caixa') }); mudar({ caixaId: id }); }, 'Caixa aberto')) fechar();
  };
  return html`<${Modal} titulo="Abrir caixa" aoFechar=${fechar}><form onSubmit=${abrir}><p>Conte o dinheiro que está na gaveta agora, antes da primeira venda.</p><${Chave} v=${contar} mudar=${setContar} rotulo="Contar cédulas e moedas"/>
    ${contar ? html`<${Contador} v=${ced} mudar=${setCed}/>` : html`<${Campo} rotulo="Dinheiro na gaveta"><${Valor} v=${v} mudar=${setV} data-foco/><//>`}<button class="botao principal largo grande">Abrir caixa</button></form><//>`;
}
function Movimento({ tipo, caixa, fechar }) {
  const [v, setV] = useState(null), [m, setM] = useState(''), sangria = tipo === 'sangria';
  const f = async e => {
    e.preventDefault(); if (!(v > 0)) return aviso('Informe o valor.', 'erro'); if (!m.trim()) return aviso('Escreva o motivo.', 'erro');
    if (sangria && v > caixa.saldo.formas.dinheiro && !(await perguntar({ titulo: 'Tirar mais do que há no caixa?', texto: 'Pela conta do sistema não há tanto dinheiro na gaveta.', botao: 'Registrar mesmo assim' }))) return;
    if (await tentar(() => enfileirar('caixa_mov', { id: uuid(), caixa_id: caixa.id, tipo, valor: v, motivo: m.trim() }), sangria ? 'Sangria registrada' : 'Suprimento registrado')) fechar();
  };
  return html`<${Modal} titulo=${sangria ? 'Sangria: tirar dinheiro' : 'Suprimento: colocar dinheiro'} classe="estreito" aoFechar=${fechar}><form onSubmit=${f}><${Campo} rotulo="Valor"><${Valor} v=${v} mudar=${setV} data-foco/><//><${Campo} rotulo="Motivo"><${Texto} v=${m} mudar=${setM} placeholder=${sangria ? 'Ex.: pagar fornecedor, levar ao cofre' : 'Ex.: troco'}/><//><button class="botao principal largo">${sangria ? 'Registrar sangria' : 'Registrar suprimento'}</button></form><//>`;
}
function FecharCaixa({ caixa, fechar }) {
  const [passo, setPasso] = useState(1), [ced, setCed] = useState({}), [usar, setUsar] = useState(true), [cont, setCont] = useState({ dinheiro: null, pix: null, debito: null, credito: null }), [obs, setObs] = useState(''), [indo, setIndo] = useState(false);
  const contado = { ...cont, dinheiro: usar ? totalCedulas(ced) : cont.dinheiro || 0 }, esp = caixa.saldo.formas;
  const dif = r2(Object.keys(esp).reduce((s, k) => s + (contado[k] || 0) - esp[k], 0));
  const f = async () => {
    setIndo(true);
    const d = { id: caixa.id, contado: Object.fromEntries(Object.keys(esp).map(k => [k, contado[k] || 0])), cedulas: usar ? ced : null, observacao: obs };
    if (await tentar(async () => { await enfileirar('caixa_fechar', d, { junto: k => k.delete('caixa') }); mudar({ caixaId: null }); }, 'Caixa fechado')) fechar(); else setIndo(false);
  };
  return html`<${Modal} titulo=${passo === 1 ? 'Fechar caixa: contagem' : 'Fechar caixa: conferência'} aoFechar=${fechar} rodape=${passo === 1 ? html`<button type="button" class="botao principal grande largo" onClick=${() => setPasso(2)}>Conferir</button>` : html`<button type="button" class="botao" onClick=${() => setPasso(1)}>Contar de novo</button><button type="button" class="botao principal" disabled=${indo} onClick=${f}>Fechar caixa</button>`}>
    ${passo === 1 ? html`<${Chave} v=${usar} mudar=${setUsar} rotulo="Contar cédulas e moedas"/>${usar ? html`<${Contador} v=${ced} mudar=${setCed}/>` : html`<${Campo} rotulo="Dinheiro na gaveta"><${Valor} v=${cont.dinheiro} mudar=${x => setCont({ ...cont, dinheiro: x })}/><//>`}
      <p class="nota">Agora some os comprovantes da maquininha e do banco.</p><div class="tripla">${['pix', 'debito', 'credito'].map(k => html`<${Campo} rotulo=${FORMAS[k]}><${Valor} v=${cont[k]} mudar=${x => setCont({ ...cont, [k]: x })}/><//>`)}</div>`
    : html`<${Conferencia} esperado=${esp} contado=${contado}/><div class=${'diferenca ' + (dif === 0 ? 'bom' : 'alerta')}><span>${dif === 0 ? 'Tudo certo' : dif < 0 ? 'Está faltando' : 'Está sobrando'}</span><b>${brl(Math.abs(dif))}</b></div>
      ${!E.online && html`<p class="nota">${local ? 'Sem o PC da loja' : 'Sem internet'}: se outro aparelho vendeu neste caixa, o valor esperado pode mudar quando a conexão voltar.</p>`}<${Campo} rotulo="Observação"><${Texto} v=${obs} mudar=${setObs} placeholder=${dif ? 'O que pode explicar a diferença?' : ''}/><//>`}<//>`;
}
const Conferencia = ({ esperado, contado }) => html`<table class="simples"><thead><tr><th></th><th class="num">Esperado</th>${contado && html`<th class="num">Contado</th><th class="num">Diferença</th>`}</tr></thead><tbody>${Object.keys(FORMAS).filter(k => k in esperado).map(k => { const d = r2((contado?.[k] || 0) - esperado[k]); return html`<tr><td>${FORMAS[k]}</td><td class="num">${brl(esperado[k])}</td>${contado && html`<td class="num">${brl(contado[k] || 0)}</td><td class=${'num ' + (d ? 'ruim' : '')}>${d ? brl(d) : 'Certo'}</td>`}</tr>`; })}</tbody></table>`;

export function Caixa() {
  const c = caixaAtual(), [p, setP] = useState(null), [aba, setAba] = useState('este'), s = c?.saldo;
  return html`<${Titulo} t="Caixa"/><${Escolha} rotulo="Ver" v=${aba} mudar=${setAba} opcoes=${{ este: 'Neste aparelho', todos: admin() ? 'Todos os caixas' : 'Meus caixas' }}/>
    ${aba === 'todos' ? html`<${Todos}/>` : !c ? html`<${Vazio} icone="caixa" titulo="Nenhum caixa aberto neste aparelho" texto="Abra o caixa para começar a vender."><div class="botoes"><${Botao} tipo="principal grande" onClick=${() => setP('abrir')}>Abrir caixa<//>${E.caixas.map(x => html`<${Botao} onClick=${() => usarCaixa(x.id)}>Usar o caixa ${x.numero} (${x.aparelho})<//>`)}</div><//>`
    : html`<div class="caixa-atual"><section class="gaveta"><small>Dinheiro na gaveta agora</small><${Etiqueta} v=${s.formas.dinheiro} classe="gigante"/><p>Caixa ${c.numero || 'novo'} em ${c.aparelho || E.aparelho.nome}. Aberto por ${quem(c.aberto_por)}, ${quando(c.aberto_em).toLowerCase()}, com ${brl(c.saldo_inicial)}.</p>
        <div class="botoes"><${Botao} n="suprimento" onClick=${() => setP('suprimento')}>Suprimento<//><${Botao} n="sangria" onClick=${() => setP('sangria')}>Sangria<//><${Botao} tipo="principal" n="cadeado" onClick=${() => setP('fechar')}>Fechar caixa<//></div>${c.aparelho_id !== E.aparelho.id && html`<button type="button" class="link" onClick=${() => usarCaixa(null)}>Parar de usar este caixa aqui</button>`}</section>
      <section><h2>Movimento</h2><${Resumo} s=${s}/></section></div>`}
    ${p === 'abrir' && html`<${AbrirCaixa} fechar=${() => setP(null)}/>`}${['sangria', 'suprimento'].includes(p) && html`<${Movimento} tipo=${p} caixa=${c} fechar=${() => setP(null)}/>`}${p === 'fechar' && c && html`<${FecharCaixa} caixa=${c} fechar=${() => setP(null)}/>`}`;
}
const Resumo = ({ s }) => html`<table class="simples"><tbody>${[['Vendas (' + s.qtd + ')', s.vendas], ['Dinheiro na abertura', s.saldo_inicial], ['Pix', s.formas.pix], ['Débito', s.formas.debito], ['Crédito', s.formas.credito], ['Vendido fiado', s.fiado], ['Fiado recebido', s.recebimentos], ['Suprimentos', s.suprimentos], ['Sangrias', -s.sangrias], ['Devoluções', -s.devolucoes]].map(([r, v]) => html`<tr><td>${r}</td><td class="num">${brl(v)}</td></tr>`)}</tbody></table>`;

function Todos() {
  const [per, setPer] = usePeriodo('sete'), [u, setU] = useState(''), [dif, setDif] = useState(false), [ver, setVer] = useState(null);
  const q = useConsulta('pdv_caixas', { f: { de: per.de, ate: per.ate, usuario: u || null, com_diferenca: dif } });
  return html`<div class="filtros"><${Periodo} v=${per} mudar=${setPer}/>${admin() && html`<select aria-label="Usuário" value=${u} onChange=${e => setU(e.target.value)}><option value="">Todas as pessoas</option>${E.usuarios.map(x => html`<option value=${x.id}>${x.nome}</option>`)}</select>`}<${Chave} v=${dif} mudar=${setDif} rotulo="Só com diferença"/></div>
    <${Espera} q=${q}>${l => html`<${Lista} linhas=${l} abrir=${setVer} vazio=${html`<${Vazio} icone="caixa" titulo="Nenhum caixa neste período"/>`} colunas=${[
      { t: 'Caixa', v: c => html`<b>${c.numero}</b> ${!c.fechado_em && html`<${Selo} tipo="bom">Aberto agora<//>`}` }, { t: 'Aparelho', v: c => c.aparelho }, { t: 'Aberto', v: c => html`${quando(c.aberto_em)}<small>${c.aberto_por}</small>` }, { t: 'Fechado', v: c => c.fechado_em ? html`${quando(c.fechado_em)}<small>${c.fechado_por}</small>` : '' },
      { t: 'Vendas', num: 1, v: c => brl(c.esperado.vendas) }, { t: 'Em dinheiro', num: 1, v: c => brl(c.esperado.formas.dinheiro) }, { t: 'Diferença', num: 1, v: c => c.fechado_em ? html`<span class=${c.diferenca ? 'ruim' : ''}>${c.diferenca ? brl(c.diferenca) : 'Certo'}</span>` : '' }]}
      cartao=${c => html`<div class="entre"><strong>Caixa ${c.numero}, ${c.aparelho}</strong>${c.fechado_em ? html`<${Selo} tipo=${c.diferenca ? 'alerta' : ''}>${c.diferenca ? brl(c.diferenca) : 'Certo'}<//>` : html`<${Selo} tipo="bom">Aberto<//>`}</div><p>${c.aberto_por}, ${quando(c.aberto_em).toLowerCase()}</p><p>Vendas <b>${brl(c.esperado.vendas)}</b></p>`}/>`}<//>
    ${ver && html`<${VerCaixa} id=${ver.id} inicial=${ver} fechar=${() => setVer(null)}/>`}`;
}
export function VerCaixa({ id, inicial, fechar }) {
  const cx = useConsulta('pdv_caixas', { f: { id } }), q = useConsulta('pdv_caixa', { p_id: id }), [venda, setVenda] = useState(null), [enc, setEnc] = useState(false), c = cx.dados?.[0] || inicial;
  const papel = () => imprimir(html`<div class="recibo" style="width:72mm"><h1>${E.loja.nome}</h1><p>Caixa ${c.numero}, ${c.aparelho}</p><p>Aberto: ${dia(c.aberto_em)} ${hora(c.aberto_em)}, ${c.aberto_por}</p>${c.fechado_em && html`<p>Fechado: ${dia(c.fechado_em)} ${hora(c.fechado_em)}, ${c.fechado_por}</p>`}<hr/><${Resumo} s=${c.esperado}/><hr/><${Conferencia} esperado=${c.esperado.formas} contado=${c.contado}/>${c.observacao && html`<p>${c.observacao}</p>`}</div>`, 'margin:2mm');
  return html`<${Modal} titulo=${'Caixa ' + c.numero} classe="largo" aoFechar=${fechar} rodape=${html`<${Botao} n="imprimir" onClick=${papel}>Imprimir<//>${!c.fechado_em && admin() && html`<${Botao} tipo="principal" onClick=${() => setEnc(true)}>Fechar este caixa<//>`}`}>
    <p>${c.aparelho}. Aberto por <b>${c.aberto_por}</b> em ${dia(c.aberto_em)} às ${hora(c.aberto_em)}. ${c.fechado_em ? html`Fechado por <b>${c.fechado_por}</b> em ${dia(c.fechado_em)} às ${hora(c.fechado_em)}.` : 'Ainda aberto: os números mudam ao vivo.'}</p>${c.observacao && html`<p class="nota">${c.observacao}</p>`}
    <div class="colunas-2"><section><h3>Conferência</h3><${Conferencia} esperado=${c.esperado.formas} contado=${c.contado}/>${c.cedulas && html`<details><summary>Cédulas e moedas contadas</summary><p>${Object.entries(c.cedulas).filter(([, n]) => n).sort((a, b) => b[0] - a[0]).map(([k, n]) => `${n} × ${brl(k)}`).join(', ')}</p></details>`}</section><section><h3>Movimento</h3><${Resumo} s=${c.esperado}/></section></div>
    <${Espera} q=${q}>${d => html`${d.vendas.some(v => v.apos_fechamento) && html`<p class="nota alerta"><${Icone} n="alerta" t="18"/>${plural(d.vendas.filter(v => v.apos_fechamento).length, 'venda feita sem internet chegou', 'vendas feitas sem internet chegaram')} depois do fechamento. Dinheiro esperado com ${d.vendas.filter(v => v.apos_fechamento).length === 1 ? 'ela' : 'elas'}: ${brl(d.agora.formas.dinheiro)}.</p>`}
      ${d.movs.length > 0 && html`<h3>Sangrias, suprimentos e outros</h3><ul class="linhas">${d.movs.map(m => html`<li><span><strong>${{ sangria: 'Sangria', suprimento: 'Suprimento', recebimento: 'Recebimento', devolucao: 'Devolução', estorno: 'Estorno' }[m.tipo]}${m.forma !== 'dinheiro' ? ' em ' + FORMAS[m.forma] : ''}</strong><small>${hora(m.quando)}, ${m.usuario}${m.motivo ? ': ' + m.motivo : ''}</small></span><b>${brl(['suprimento', 'recebimento'].includes(m.tipo) ? m.valor : -m.valor)}</b></li>`)}</ul>`}
      <h3>Vendas</h3>${d.vendas.length ? html`<ul class="linhas">${d.vendas.slice(0, 200).map(v => html`<li class="clica" tabindex="0" role="button" onClick=${() => setVenda(v.id)} onKeyDown=${e => e.key === 'Enter' && setVenda(v.id)}><span><strong>${v.numero}</strong><small>${hora(v.quando)}, ${v.usuario}${v.status === 'cancelada' ? ', cancelada' : ''}</small></span><b class=${v.status === 'cancelada' ? 'riscado' : ''}>${brl(v.total)}</b></li>`)}</ul>` : html`<p class="nota">Nenhuma venda neste caixa.</p>`}`}<//>
    ${venda && html`<${VerVenda} id=${venda} fechar=${() => setVenda(null)}/>`}${enc && html`<${FecharCaixa} caixa=${{ id: c.id, saldo: c.esperado }} fechar=${() => { setEnc(false); fechar(); }}/>`}<//>`;
}
