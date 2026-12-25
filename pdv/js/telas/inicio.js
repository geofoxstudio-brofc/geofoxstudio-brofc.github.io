import { html, useState, useEffect, E, brl, qtd, admin, ir, soma, FORMAS, quando, semana, iso, plural, hora } from '../base.js';
import { Icone, Vazio, Etiqueta, Selo, Botao, Titulo, useConsulta, Colunas } from '../ui.js';
import { listaClientes, estoqueDe, caixaAtual, listaPedidos } from '../sessao.js';
import { estoqueBaixo } from './produtos.js';
import { nomeAcao } from './ajustes.js';
import { VerCaixa } from './caixa.js';
import { VerVenda, Situacao } from './historico.js';
import { todos } from '../banco.js';

const recente = v => Date.now() - new Date(v.quando) < 7 * 864e5, minha = v => admin() || [v.usuario_id, v.vendedor_id].includes(E.eu.id);
/** O mesmo produto lançado duas vezes na venda aparece somado. */
const juntar = itens => [...itens.reduce((m, i) => m.set(i.nome, (m.get(i.nome) || 0) + i.qtd), new Map())];
/** As últimas vendas com o que saiu em cada uma. O primeiro toque marca, o segundo abre a venda inteira. */
function Ultimas({ doServidor, fila }) {
  const [marcada, setMarcada] = useState(null), [ver, setVer] = useState(null), [daqui, setDaqui] = useState(null);
  useEffect(() => { if (!doServidor) todos('vendas').then(l => setDaqui(l.filter(v => recente(v) && minha(v))), () => setDaqui([])); }, [!doServidor, fila.length]);
  const base = doServidor || daqui, ja = new Set((base || []).map(v => v.id)), presas = new Set(fila.map(f => f.op.dados.id));
  const l = [...fila.filter(f => !ja.has(f.op.dados.id)).map(f => ({ ...f.op.dados, quando: f.op.quando })), ...(base || [])].sort((a, b) => new Date(b.quando) - new Date(a.quando)).slice(0, 5);
  const toca = v => { if (marcada === v.id) { setMarcada(null); setVer(v); } else setMarcada(v.id); };
  return html`<section class="ultimas"><h2>${admin() ? 'Últimas vendas' : 'Suas últimas vendas'}</h2>${l.length ? html`<ul class="linhas">${l.map(v => {
    const itens = juntar(v.itens), muitos = itens.length > 4, formas = [...new Set(v.formas || v.pagamentos.map(p => p.forma))].map(f => FORMAS[f]).join(' + ');
    return html`<li key=${v.id} class=${'clica' + (marcada === v.id ? ' marcada' : '')} role="button" tabindex="0" onClick=${() => toca(v)} onKeyDown=${e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toca(v); } }}>
      <span>${(muitos ? itens.slice(0, 3) : itens).map(([nome, q]) => html`<strong>${q === 1 ? '' : html`<b>${qtd(q)}×</b> `}${nome}</strong>`)}${muitos && html`<strong>e mais ${itens.length - 3} produtos</strong>`}
        <small>${[iso(new Date(v.quando)) === iso() ? hora(v.quando) : quando(v.quando), formas].filter(Boolean).join(', ')}</small>${marcada === v.id && html`<small class="dica">${E.toque ? 'Toque' : 'Clique'} de novo para ver a venda toda</small>`}</span>
      <span class="num"><b class=${v.status === 'cancelada' ? 'riscado' : ''}>${brl(v.total)}</b>${Situacao({ status: v.status, devolvido: v.devolvido })}</span></li>`; })}</ul><button type="button" class="link" onClick=${() => ir('historico')}>Ver todas as vendas</button>` : html`<p class="nota">${base ? 'Nenhuma venda nos últimos 7 dias.' : 'Carregando…'}</p>`}
    ${ver && html`<${VerVenda} id=${ver.id} local=${presas.has(ver.id)} fechar=${() => setVer(null)}/>`}</section>`;
}

export function Inicio() {
  const q = useConsulta('pdv_inicio', {}), d = q.dados, [ver, setVer] = useState(null), baixo = estoqueBaixo(), dev = listaClientes().filter(c => c.saldo > 0), ct = E.contas, h = new Date().getHours();
  const fila = E.fila.filter(f => f.op.tipo === 'venda' && minha({ usuario_id: f.op.usuario, vendedor_id: f.op.dados.vendedor_id })), hojeV = (d?.hoje.total || 0) + soma(fila, f => f.op.dados.total), n = (d?.hoje.qtd || 0) + fila.length, ped = listaPedidos(), eu = caixaAtual();
  return html`<${Titulo} t=${(h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite') + ', ' + E.eu.nome.split(' ')[0]}><${Botao} tipo="principal" n="vender" onClick=${() => ir('vender')}>Vender<//><//>
    <div class="inicio"><section class="hoje"><small>${admin() ? 'Vendido hoje' : 'Suas vendas hoje'}</small>${d || fila.length ? html`<${Etiqueta} v=${hojeV} classe="gigante"/><p>${plural(n, 'venda', 'vendas')}${d?.hoje.lucro !== undefined ? html`, lucro bruto de <b>${brl(d.hoje.lucro)}</b>` : ''}</p>` : html`<p>${q.erro || 'Carregando…'}</p>`}
        ${d?.formas && Object.keys(d.formas).length > 0 && html`<dl class="por-forma">${Object.entries(d.formas).sort((a, b) => b[1] - a[1]).map(([f, v]) => html`<div><dt>${FORMAS[f]}</dt><dd>${brl(v)}</dd></div>`)}</dl>`}</section>
      <${Ultimas} doServidor=${d?.vendas} fila=${fila}/>
      ${d?.semana && html`<section class="quadro-grafico"><h2>Últimos 7 dias, em R$</h2><${Colunas} dados=${d.semana.map(x => ({ rotulo: x.dia === iso() ? 'hoje' : semana(x.dia), valor: x.total, destaque: x.dia === iso() }))}/></section>`}
      <section><h2>Caixas abertos</h2>${E.caixas.length || eu ? html`<ul class="linhas">${(admin() ? E.caixas : eu ? [eu] : []).map(c => html`<li class="clica" role="button" tabindex="0" onClick=${() => (admin() ? setVer(c.id) : ir('caixa'))} onKeyDown=${e => e.key === 'Enter' && (admin() ? setVer(c.id) : ir('caixa'))}><span><strong>${c.aparelho || E.aparelho.nome}</strong><small>${E.usuarios.find(u => u.id === c.aberto_por)?.nome}, ${quando(c.aberto_em).toLowerCase()}</small></span><span class="num"><b>${brl(c.saldo.vendas)}</b><small>${brl(c.saldo.formas.dinheiro)} na gaveta</small></span></li>`)}</ul>` : html`<p class="nota">Nenhum caixa aberto. <button type="button" class="link" onClick=${() => ir('caixa')}>Abrir caixa</button></p>`}</section>
      ${ped.length > 0 && html`<section><h2>Pedidos em aberto</h2><ul class="linhas">${ped.slice(0, 5).map(p => html`<li><span><strong>${p.nome || p.numero}</strong><small>${quando(p.quando)}</small></span><b>${brl(p.total)}</b></li>`)}</ul></section>`}
      <section><h2>Estoque baixo</h2>${baixo.length ? html`<ul class="linhas">${baixo.slice(0, 6).map(p => html`<li><span><strong>${p.nome}</strong><small>avisar em ${qtd(p.estoque_min)}</small></span><b class="ruim">${qtd(estoqueDe(p))}</b></li>`)}</ul>${baixo.length > 6 && admin() ? html`<button type="button" class="link" onClick=${() => ir('estoque')}>Ver todos os ${baixo.length}</button>` : ''}` : html`<p class="nota">Nada em falta.</p>`}</section>
      ${ct && html`<section><h2>Contas a pagar</h2>${ct.vencidas + ct.semana ? html`<ul class="linhas">${ct.vencidas > 0 && html`<li><span><strong>${plural(ct.vencidas, 'vencida', 'vencidas')}</strong></span><b class="ruim">${brl(ct.valor_vencidas)}</b></li>`}${ct.semana > 0 && html`<li><span><strong>${plural(ct.semana, 'vence', 'vencem')} em até 7 dias</strong></span><b>${brl(ct.valor_semana)}</b></li>`}</ul><button type="button" class="link" onClick=${() => ir('contas')}>Ver contas</button>` : html`<p class="nota">Nada vence nos próximos 7 dias.</p>`}</section>`}
      <section><h2>Fiado a receber</h2>${dev.length ? html`<p class="valorzao">${brl(soma(dev, c => c.saldo))}</p><ul class="linhas">${dev.sort((a, b) => b.saldo - a.saldo).slice(0, 4).map(c => html`<li><span><strong>${c.nome}</strong></span><b>${brl(c.saldo)}</b></li>`)}</ul><button type="button" class="link" onClick=${() => ir('clientes')}>Ver clientes</button>` : html`<p class="nota">Ninguém devendo.</p>`}</section>
      ${d?.alertas?.length > 0 && html`<section class="alertas"><h2>Para conferir</h2><ul class="linhas registro">${d.alertas.map(a => html`<li><${Icone} n="alerta"/><span><strong>${nomeAcao(a.acao)}</strong> ${a.descricao}<small>${a.usuario ? a.usuario + ', ' : ''}${quando(a.quando).toLowerCase()}</small></span></li>`)}</ul></section>`}
    </div>${ver && html`<${VerCaixa} id=${ver} inicial=${(c => ({ ...c, aberto_por: E.usuarios.find(u => u.id === c.aberto_por)?.nome, esperado: c.saldo }))(E.caixas.find(c => c.id === ver) || eu)} fechar=${() => setVer(null)}/>`}`;
}
