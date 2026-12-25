import { html, useState, useEffect, useLayoutEffect, useRef, useMemo, E, mudar, brl, qtd, norm, r2, soma, aviso, ir, FORMAS, cfg, admin, perguntar, plural, hora } from '../base.js';
import { Icone, Modal, Campo, Texto, Valor, Quantidade, Busca, Vazio, Etiqueta, Escolha, Leitor, Botao, Pessoa, Selo } from '../ui.js';
import { estoqueDe, listaClientes, cliente, caixaAtual, usarCaixa, listaPedidos, enfileirar } from '../sessao.js';
import { atual, contas, adicionar, mudarQtd, mexer, trocar, novo, motivos, liberar, concluir, guardarPedido } from '../carrinho.js';
import { imprimirRecibo, mandar, textoRecibo } from '../recibo.js';
import { FormCliente } from './clientes.js';
import { AbrirCaixa } from './caixa.js';

const porCodigo = c => [...E.produtos.values()].find(p => p.ativo && p.codigo && p.codigo === c.trim());
export const acharProdutos = t => { const ps = norm(t).split(/\s+/).filter(Boolean); return [...E.produtos.values()].filter(p => p.ativo && ps.every(x => p._n?.includes(x) ?? (p._n = norm(p.nome + ' ' + (p.codigo || '') + ' ' + (p.marca || ''))).includes(x))); };

export function Vender() {
  const [busca, setBusca] = useState(''), [cat, setCat] = useState('fav'), [painel, setPainel] = useState(null), [aberto, setAberto] = useState(false), [feita, setFeita] = useState(null);
  const campo = useRef(), c = atual(), v = contas(c), caixa = caixaAtual();
  const tem = c.itens.length > 0;

  const favoritos = useMemo(() => [...E.produtos.values()].some(p => p.ativo && p.favorito), [E.pulso, E.produtos.size]);
  const catReal = cat === 'fav' && !favoritos ? 'todos' : cat;
  const lista = useMemo(() => {
    const l = busca ? acharProdutos(busca.replace(/^\d+([.,]\d+)?\*/, '')) : [...E.produtos.values()].filter(p => p.ativo && (catReal === 'todos' || (catReal === 'fav' ? p.favorito : p.categoria_id === catReal)));
    return l.sort((a, b) => (b.favorito - a.favorito) || a.nome.localeCompare(b.nome));
  }, [busca, catReal, E.pulso, E.produtos.size]);

  const lerCodigo = t => { const m = t.match(/^(?:(\d+(?:[.,]\d+)?)\*)?(.+)$/); const p = m && porCodigo(m[2]); if (p) adicionar(p, m[1] ? Number(m[1].replace(',', '.')) : 1); return !!p; };
  const enter = () => {
    const t = busca.trim(); if (!t) return;
    const m = t.match(/^(\d+(?:[.,]\d+)?)\*/);
    if (lerCodigo(t)) return setBusca('');
    if (lista.length === 1 || (lista.length && !/^\d{6,}$/.test(t))) { adicionar(lista[0], m ? Number(m[1].replace(',', '.')) : 1); setBusca(''); }
    else aviso(/^\d+$/.test(t) ? `Código ${t} não cadastrado.` : 'Nenhum produto encontrado.', 'erro');
  };
  const vistos = useRef([]);
  const pagar = async () => {
    if (!tem) return aviso('Coloque um produto na venda primeiro.', 'alerta');
    if (!caixa) return setPainel('caixa');
    const lista = motivos(c), l = await liberar(c.op, lista);
    if (l === false) return;
    vistos.current = lista;
    if (l.autorizacao) await trocar({ ...atual(), autorizacao: l.autorizacao });
    setPainel('pagar');
  };
  const atalho = useRef();
  atalho.current = e => {
    if (E.dialogos.length || document.querySelector('dialog[open]')) { if (/^F([2-6]|9)$/.test(e.key)) e.preventDefault(); return; }
    const k = { F2: pagar, F3: () => tem && setPainel('desconto'), F4: () => setPainel('obs'), F5: () => setPainel('cliente'), F6: () => setPainel('vendedor'), F9: () => setPainel('entrega') }[e.key];
    if (k) { e.preventDefault(); k(); return; }
    // Leitor de código de barras (ou digitação) sem o cursor na busca: leva para a busca.
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && e.key !== ' ') campo.current?.focus();
  };
  useLayoutEffect(() => { const f = e => atalho.current(e); addEventListener('keydown', f); if (!E.toque) campo.current?.focus(); return () => removeEventListener('keydown', f); }, []);
  const fechar = () => { setPainel(null); if (!E.toque) setTimeout(() => campo.current?.focus(), 30); };
  const pedidos = listaPedidos();

  const carrinho = html`<${Carrinho} c=${c} v=${v} pagar=${pagar} abrir=${setPainel}/>`;
  return html`<div class="vender">
    <section class="vitrine">
      <div class="linha"><div class="busca"><${Icone} n="busca"/><input ref=${campo} type="search" enterkeyhint="done" autocomplete="off" aria-label="Buscar produto ou ler código" placeholder=${E.pc ? 'Nome ou código de barras (3* antes = 3 unidades)' : 'Nome ou código'} value=${busca} onInput=${e => setBusca(e.target.value)} onKeyDown=${e => { if (e.key === 'Enter') { e.preventDefault(); enter(); } else if (e.key === 'Escape') setBusca(''); }}/></div>
        <button type="button" class="botao so" aria-label="Ler código com a câmera" onClick=${() => setPainel('camera')}><${Icone} n="codigo"/></button>
        <button type="button" class="botao so" aria-label=${'Pedidos em aberto: ' + pedidos.length} title="Pedidos em aberto" onClick=${() => setPainel('pedidos')}><${Icone} n="pausa"/>${pedidos.length > 0 && html`<b class="conta">${pedidos.length}</b>`}</button></div>
      ${!busca && html`<div class="fichas" role="tablist">${[...(favoritos ? [{ id: 'fav', nome: 'Favoritos', cor: '#D97A00' }] : []), { id: 'todos', nome: 'Todos', cor: '#4B5A63' }, ...E.categorias].map(k => html`<button type="button" role="tab" aria-selected=${catReal === k.id} style=${{ '--c': k.cor }} class=${catReal === k.id ? 'ativo' : ''} onClick=${() => setCat(k.id)}>${k.nome}</button>`)}</div>`}
      ${lista.length ? html`<${Grade} lista=${lista} c=${c}/>` : html`<${Vazio} icone="produtos" titulo=${busca ? 'Nada encontrado' : 'Nenhum produto aqui'} texto=${busca ? 'Confira o nome ou o código.' : admin() ? 'Cadastre em Produtos ou importe uma planilha em Ajustes.' : 'Peça ao Admin para cadastrar os produtos.'}/>`}
    </section>
    ${E.pc ? html`<aside class="comanda">${carrinho}</aside>` : html`<button type="button" class="barra-carrinho" disabled=${!tem} onClick=${() => setAberto(true)}><span>${tem ? plural(v.pecas, 'item', 'itens') : 'Carrinho vazio'}</span><${Etiqueta} v=${v.total}/><b>${tem ? 'Ver venda' : ''}</b></button>`}
    ${!E.pc && aberto && html`<${Modal} titulo="Venda" classe="cheio" aoFechar=${() => setAberto(false)}>${carrinho}<//>`}
    ${painel === 'desconto' && html`<${Desconto} c=${c} fechar=${fechar}/>`}
    ${painel === 'obs' && html`<${Observacao} c=${c} fechar=${fechar}/>`}
    ${painel === 'cliente' && html`<${EscolherCliente} fechar=${fechar} escolher=${id => { mexer(x => { x.cliente_id = id; }); fechar(); }} tirar=${c.cliente_id}/>`}
    ${painel === 'vendedor' && html`<${Modal} titulo="Quem vendeu?" classe="estreito" aoFechar=${fechar}><div class="pessoas">${E.usuarios.filter(u => u.ativo !== false).map(u => html`<button type="button" class=${(c.vendedor_id || E.eu.id) === u.id ? 'ativo' : ''} onClick=${() => { mexer(x => { x.vendedor_id = u.id; }); fechar(); }}><${Pessoa} u=${u} t="64"/>${u.nome}</button>`)}</div><//>`}
    ${painel === 'entrega' && html`<${Entrega} c=${c} fechar=${fechar}/>`}
    ${painel === 'camera' && html`<${Leitor} varios aoFechar=${fechar} aoLer=${x => lerCodigo(x) ? aviso(porCodigo(x).nome + ' na venda') : aviso(`Código ${x} não cadastrado.`, 'erro')}/>`}
    ${painel === 'pedidos' && html`<${Pedidos} pedidos=${pedidos} fechar=${fechar} aoAbrir=${() => { fechar(); }}/>`}
    ${painel === 'guardar' && html`<${Guardar} c=${c} fechar=${fechar} pronto=${() => { fechar(); setAberto(false); }}/>`}
    ${painel === 'caixa' && html`<${EscolherCaixa} fechar=${fechar}/>`}
    ${painel === 'pagar' && html`<${Pagamento} vistos=${vistos.current} c=${atual()} fechar=${fechar} pronto=${r => { setPainel(null); setAberto(false); setFeita(r); }}/>`}
    ${feita && html`<${Pronta} v=${feita} fechar=${() => { setFeita(null); fechar(); }}/>`}
  </div>`;
}

function Grade({ lista, c }) {
  const [n, setN] = useState(80);
  useEffect(() => setN(80), [lista]);
  const no = new Map(); c.itens.forEach(i => no.set(i.produto_id, (no.get(i.produto_id) || 0) + i.qtd));
  const cor = id => E.categorias.find(k => k.id === id)?.cor || '#4B5A63';
  return html`<div class="grade">${lista.slice(0, n).map(p => { const e = estoqueDe(p), f = E.fotos.get(p.foto_id); return html`<button type="button" key=${p.id} class="produto" style=${{ '--c': cor(p.categoria_id) }} onClick=${() => adicionar(p)}>
    ${f && html`<img src=${f} alt="" loading="lazy"/>`}<strong>${p.nome}</strong><span class="pe"><${Etiqueta} v=${p.preco}/>${e !== null && html`<small class=${e <= 0 ? 'zerado' : ''}>${e <= 0 ? 'Sem estoque' : qtd(e) + ' un.'}</small>`}</span>${no.has(p.id) && html`<b class="conta">${qtd(no.get(p.id))}</b>`}</button>`; })}</div>
    ${lista.length > n && html`<button type="button" class="botao largo" onClick=${() => setN(n + 120)}>Mostrar mais (${lista.length - n})</button>`}`;
}

function Carrinho({ c, v, pagar, abrir }) {
  const [item, setItem] = useState(null), fim = useRef(), n = c.itens.length;
  useEffect(() => { if (E.pc) fim.current?.scrollIntoView({ block: 'nearest' }); }, [n]);
  const cl = cliente(c.cliente_id), vend = E.usuarios.find(u => u.id === c.vendedor_id);
  const acao = (k, i, r, on) => html`<button type="button" class=${on ? 'ativo' : ''} onClick=${() => abrir(k[0])} title=${r}><${Icone} n=${i} t="18"/><span>${r}</span>${E.pc && html`<kbd>${k[1]}</kbd>`}</button>`;
  return html`<div class="carrinho">
    ${(c.nome || cl || c.troca) && html`<div class="cab">${c.nome && html`<${Selo}>${c.nome}<//>`}${cl && html`<${Selo} tipo=${cl.saldo > 0 ? 'alerta' : ''}>${cl.nome}${cl.saldo > 0 ? ' deve ' + brl(cl.saldo) : cl.saldo < 0 ? ' tem crédito de ' + brl(-cl.saldo) : ''}<//>`}${c.troca && html`<${Selo} tipo="bom">Vale-troca ${brl(c.troca.valor)}<//>`}</div>`}
    <ul class="itens">${n ? c.itens.map(i => html`<li key=${i.k}><button type="button" class="nome" onClick=${() => setItem(i)}><strong>${i.nome}</strong><small>${brl(i.preco)}${i.preco !== i.tabela ? ' (tabela ' + brl(i.tabela) + ')' : ''}</small></button>
        <div class="passo"><button type="button" aria-label=${'Tirar um ' + i.nome} onClick=${() => mudarQtd(i.k, r2(i.qtd - 1))}><${Icone} n=${i.qtd <= 1 ? 'lixo' : 'menos'} t="18"/></button><span>${qtd(i.qtd)}</span><button type="button" aria-label=${'Mais um ' + i.nome} onClick=${() => mudarQtd(i.k, r2(i.qtd + 1))}><${Icone} n="mais" t="18"/></button></div>
        <b>${brl(i.qtd * i.preco)}</b></li>`) : html`<li class="nada"><${Icone} n="vender" t="32"/><p>Toque num produto ou leia o código de barras.</p></li>`}<li ref=${fim} class="fim"></li></ul>
    <div class="opcoes">${acao(['desconto', 'F3'], 'desconto', 'Desconto', v.desconto > 0)}${acao(['obs', 'F4'], 'nota', 'Observação', !!c.observacao)}${acao(['cliente', 'F5'], 'cliente', 'Cliente', !!cl)}${acao(['vendedor', 'F6'], 'etiqueta', vend ? vend.nome : 'Vendedor', !!vend)}${acao(['entrega', 'F9'], 'entrega', 'Entrega', !!c.entrega)}</div>
    <div class="soma">${(v.desconto > 0 || v.taxa > 0) && html`<p><span>Subtotal</span><span>${brl(v.subtotal)}</span></p>`}${v.desconto > 0 && html`<p><span>Desconto</span><span>-${brl(v.desconto)}</span></p>`}${v.taxa > 0 && html`<p><span>Entrega</span><span>${brl(v.taxa)}</span></p>`}
      <div class="total"><span>Total</span><${Etiqueta} v=${v.total} classe="grande"/></div></div>
    <div class="fechar"><button type="button" class="botao so" disabled=${!n} aria-label="Limpar venda" title="Limpar venda" onClick=${async () => { if (await perguntar({ titulo: 'Limpar esta venda?', texto: c.numero ? 'O pedido guardado continua em "Pedidos em aberto".' : 'Os itens serão retirados do carrinho.', botao: 'Limpar', perigo: true })) trocar(novo()); }}><${Icone} n="lixo"/></button>
      <button type="button" class="botao so" disabled=${!n} aria-label="Guardar como pedido em aberto" title="Guardar para depois" onClick=${() => abrir('guardar')}><${Icone} n="pausa"/></button>
      <button type="button" class="botao principal grande" disabled=${!n} onClick=${pagar}>Concluir${E.pc && html` <kbd>F2</kbd>`}</button></div>
    ${item && html`<${EditarItem} i=${item} fechar=${() => setItem(null)}/>`}</div>`;
}
function EditarItem({ i, fechar }) {
  const [q, setQ] = useState(i.qtd), [p, setP] = useState(i.preco);
  const salvar = e => { e.preventDefault(); if (!(q > 0) || p === null) return aviso('Confira a quantidade e o preço.', 'erro'); mexer(c => { const x = c.itens.find(y => y.k === i.k); x.qtd = r2(q); x.preco = p; }); fechar(); };
  return html`<${Modal} titulo=${i.nome} classe="estreito" aoFechar=${fechar}><form onSubmit=${salvar}><div class="dupla"><${Campo} rotulo="Quantidade"><${Quantidade} v=${q} mudar=${setQ} data-foco/><//><${Campo} rotulo="Preço de cada"><${Valor} v=${p} mudar=${setP}/><//></div>
    ${!admin() && p !== i.tabela && html`<p class="nota">Mudar o preço pede o PIN do Admin ao concluir.</p>`}<div class="pe-form"><button type="button" class="botao perigo" onClick=${() => { mudarQtd(i.k, 0); fechar(); }}>Tirar da venda</button><button class="botao principal">Salvar</button></div></form><//>`;
}
function Desconto({ c, fechar }) {
  const [tipo, setTipo] = useState(c.desconto?.tipo || 'valor'), [v, setV] = useState(c.desconto?.v ?? null), max = cfg('desconto_max', 10);
  const usar = e => { e.preventDefault(); if (tipo === 'pct' && v > 100) return aviso('O desconto não pode passar de 100%.', 'erro'); mexer(x => { x.desconto = v > 0 ? { tipo, v } : null; }); fechar(); };
  return html`<${Modal} titulo="Desconto" classe="estreito" aoFechar=${fechar}><form onSubmit=${usar}><${Escolha} rotulo="Tipo de desconto" v=${tipo} mudar=${t => { setTipo(t); setV(null); }} opcoes=${{ valor: 'Em reais', pct: 'Em %' }}/>
    <${Campo} rotulo=${tipo === 'pct' ? 'Porcentagem' : 'Valor'}>${tipo === 'pct' ? html`<${Quantidade} key="p" v=${v} mudar=${setV} data-foco/>` : html`<${Valor} key="v" v=${v} mudar=${setV} data-foco/>`}<//>
    ${tipo === 'pct' && html`<div class="rapidos">${[5, 10, 15, 20].map(n => html`<button type="button" class="botao" onClick=${() => setV(n)}>${n}%</button>`)}</div>`}
    ${!admin() && html`<p class="nota">Acima de ${max}% pede o PIN do Admin.</p>`}<button class="botao principal largo">${v > 0 ? 'Aplicar desconto' : 'Ficar sem desconto'}</button></form><//>`;
}
function Observacao({ c, fechar }) {
  const [t, setT] = useState(c.observacao);
  const f = e => { e.preventDefault(); mexer(x => { x.observacao = t.trim(); }); fechar(); };
  return html`<${Modal} titulo="Observação" classe="estreito" aoFechar=${fechar}><form onSubmit=${f}><${Campo} rotulo="Aparece no recibo e no histórico"><textarea data-foco rows="3" value=${t} onInput=${e => setT(e.target.value)}></textarea><//><button class="botao principal largo">Salvar observação</button></form><//>`;
}
function Entrega({ c, fechar }) {
  const cl = cliente(c.cliente_id), [d, setD] = useState(c.entrega || { nome: cl?.nome || '', telefone: cl?.telefone || '', endereco: cl?.endereco || '', taxa: Number(cfg('taxa_entrega', 0)) });
  const m = (k, x) => setD({ ...d, [k]: x });
  const f = e => { e.preventDefault(); if (!d.endereco.trim()) return aviso('Escreva o endereço da entrega.', 'erro'); mexer(x => { x.entrega = d; }); fechar(); };
  return html`<${Modal} titulo="Entrega" aoFechar=${fechar}><form onSubmit=${f}><${Campo} rotulo="Endereço"><${Texto} v=${d.endereco} mudar=${x => m('endereco', x)} data-foco/><//><div class="dupla"><${Campo} rotulo="Quem recebe"><${Texto} v=${d.nome} mudar=${x => m('nome', x)}/><//><${Campo} rotulo="Telefone"><${Texto} v=${d.telefone} mudar=${x => m('telefone', x)} inputmode="tel"/><//></div>
    <${Campo} rotulo="Taxa de entrega"><${Valor} v=${d.taxa} mudar=${x => m('taxa', x || 0)}/><//><div class="pe-form">${c.entrega && html`<button type="button" class="botao perigo" onClick=${() => { mexer(x => { x.entrega = null; }); fechar(); }}>Tirar entrega</button>`}<button class="botao principal">Salvar entrega</button></div></form><//>`;
}
export function EscolherCliente({ fechar, escolher, tirar }) {
  const [b, setB] = useState(''), [novoC, setNovo] = useState(false), n = norm(b), tel = b.replace(/\D/g, '');
  const l = listaClientes().filter(c => !b || norm(c.nome).includes(n) || (tel.length > 2 && (c.telefone || '').replace(/\D/g, '').includes(tel)));
  if (novoC) return html`<${FormCliente} c=${{ nome: tel.length > 5 ? '' : b, telefone: tel.length > 5 ? b : '' }} fechar=${() => setNovo(false)} pronto=${escolher}/>`;
  return html`<${Modal} titulo="Cliente" aoFechar=${fechar} rodape=${html`${tirar && html`<button type="button" class="botao" onClick=${() => escolher(null)}>Vender sem cliente</button>`}<button type="button" class="botao principal" onClick=${() => setNovo(true)}>Cadastrar cliente</button>`}>
    <${Busca} v=${b} mudar=${setB} dica="Nome ou telefone" data-foco onKeyDown=${e => { if (e.key === 'Enter' && l[0]) { e.preventDefault(); escolher(l[0].id); } }}/>
    <ul class="escolher">${l.slice(0, 40).map(c => html`<li><button type="button" onClick=${() => escolher(c.id)}><span><strong>${c.nome}</strong><small>${c.telefone || 'Sem telefone'}</small></span>${c.saldo > 0 ? html`<${Selo} tipo="alerta">Deve ${brl(c.saldo)}<//>` : c.saldo < 0 ? html`<${Selo} tipo="bom">Crédito ${brl(-c.saldo)}<//>` : ''}</button></li>`)}</ul>${!l.length && html`<p class="centro nota">Nenhum cliente encontrado.</p>`}<//>`;
}
function Guardar({ c, fechar, pronto }) {
  const [t, setT] = useState(c.nome || cliente(c.cliente_id)?.nome || '');
  const f = async e => { e.preventDefault(); if (!t.trim()) return aviso('Escreva um nome para achar o pedido depois.', 'erro'); await guardarPedido(c, t.trim()); aviso('Pedido guardado'); pronto(); };
  return html`<${Modal} titulo="Guardar para depois" classe="estreito" aoFechar=${fechar}><form onSubmit=${f}><${Campo} rotulo="Nome, mesa ou comanda" dica="Fica em Pedidos em aberto, em todos os aparelhos."><${Texto} v=${t} mudar=${setT} data-foco/><//><button class="botao principal largo">Guardar pedido</button></form><//>`;
}
export function Pedidos({ pedidos, fechar, aoAbrir }) {
  const abrir = async p => {
    if (atual().itens.length && atual().id !== p.id && !(await perguntar({ titulo: 'Trocar a venda atual?', texto: 'Há itens no carrinho. Guarde essa venda antes se ainda for usar.', botao: 'Trocar', perigo: true }))) return;
    await trocar({ ...novo(), ...p.carrinho, id: p.id, op: novo().op, numero: p.numero, nome: p.nome }); aoAbrir(p);
  };
  const descartar = async p => { const motivo = await perguntar({ titulo: `Descartar o pedido ${p.nome || p.numero}?`, motivo: 'Motivo', botao: 'Descartar', perigo: true }); if (motivo) { await enfileirar('pedido_descartar', { id: p.id, motivo }); aviso('Pedido descartado'); } };
  return html`<${Modal} titulo="Pedidos em aberto" aoFechar=${fechar}>${pedidos.length ? html`<ul class="escolher">${pedidos.map(p => html`<li key=${p.id}><button type="button" onClick=${() => abrir(p)}><span><strong>${p.nome || p.numero}</strong><small>${E.usuarios.find(u => u.id === p.usuario_id)?.nome}, ${hora(p.quando)}</small></span><b>${brl(p.total)}</b></button><button type="button" class="icone-so" aria-label=${'Descartar ' + (p.nome || p.numero)} onClick=${() => descartar(p)}><${Icone} n="lixo"/></button></li>`)}</ul>` : html`<${Vazio} icone="pausa" titulo="Nenhum pedido em aberto" texto="Use o botão de pausa no carrinho para guardar uma venda e receber depois."/>`}<//>`;
}
export function EscolherCaixa({ fechar }) {
  const [abrir, setAbrir] = useState(false);
  if (abrir || !E.caixas.length) return html`<${AbrirCaixa} fechar=${fechar}/>`;
  return html`<${Modal} titulo="Em qual caixa?" classe="estreito" aoFechar=${fechar}><p>Este aparelho ainda não tem um caixa.</p><ul class="escolher">${E.caixas.map(c => html`<li><button type="button" onClick=${async () => { await usarCaixa(c.id); aviso('Vendas deste aparelho vão para o caixa ' + c.numero); fechar(); }}><span><strong>Usar o caixa ${c.numero}</strong><small>${c.aparelho}, aberto por ${E.usuarios.find(u => u.id === c.aberto_por)?.nome}</small></span></button></li>`)}</ul><button type="button" class="botao principal largo" onClick=${() => setAbrir(true)}>Abrir um caixa neste aparelho</button><//>`;
}

const IC = { dinheiro: 'dinheiro', pix: 'pix', debito: 'cartao', credito: 'cartao', fiado: 'fiado' };
function Pagamento({ c, vistos, fechar, pronto }) {
  const v = contas(c), inicio = c.troca ? [{ forma: 'troca', valor: c.troca.valor, ref: c.troca.id }] : [];
  const [pags, setPags] = useState(inicio), [forma, setForma] = useState(null), [valor, setValor] = useState(null), [cli, setCli] = useState(false), [indo, setIndo] = useState(false), trava = useRef(false);
  const pago = soma(pags, p => p.valor), falta = r2(v.total - pago), dinheiro = soma(pags.filter(p => p.forma === 'dinheiro' || p.forma === 'troca'), p => p.valor);
  const troco = Math.max(0, r2(-falta)), pode = falta <= 0 && troco <= dinheiro;
  const escolher = f => { if (falta <= 0) return; if (f === 'fiado' && !atual().cliente_id) return setCli(true); setForma(f); setValor(f === 'dinheiro' ? null : falta); };
  const somar = (f, x) => {
    if (!(x > 0)) return aviso('Informe o valor.', 'erro');
    if (f !== 'dinheiro' && x > falta) return aviso(`Só falta ${brl(falta)}.`, 'erro');
    const l = [...pags, { forma: f, valor: r2(x) }]; setPags(l); setForma(null); setValor(null); return l;
  };
  const finalizar = async lista => {
    const l = lista || pags; if (trava.current) return; trava.current = true; setIndo(true);
    try {
      const p = soma(l, x => x.valor), tr = Math.max(0, r2(p - v.total)), at = atual();
      const lib = await liberar(c.op, motivos(at, soma(l.filter(x => x.forma === 'fiado'), x => x.valor)).filter(m => !vistos.includes(m)));
      if (lib === false) return;
      pronto(await concluir(at, l, tr, lib.autorizacao || at.autorizacao));
    } catch (e) { aviso(e.message, 'erro'); } finally { trava.current = false; setIndo(false); }
  };
  const confirmar = e => { e?.preventDefault(); if (forma) { const l = somar(forma, valor ?? falta); if (l && soma(l, x => x.valor) >= v.total) finalizar(l); } else if (pode) finalizar(); };
  const tecla = useRef(); tecla.current = e => { if (E.dialogos.length || cli) return; if (e.key === 'F2') { e.preventDefault(); confirmar(); } else if (!forma && /^[1-5]$/.test(e.key)) { e.preventDefault(); escolher(Object.keys(IC)[e.key - 1]); } };
  useLayoutEffect(() => { const f = e => tecla.current(e); addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  if (cli) return html`<${EscolherCliente} fechar=${() => setCli(false)} escolher=${async id => { const a = atual().autorizacao; await mexer(x => { x.cliente_id = id; }); if (a) await trocar({ ...atual(), autorizacao: a }); setCli(false); setForma('fiado'); setValor(falta); }}/>`;
  const cl = cliente(atual().cliente_id), sugestoes = [...new Set([falta, ...[5, 10, 20, 50, 100, 200].map(n => Math.ceil(falta / n) * n)])].filter(x => x >= falta).sort((a, b) => a - b).slice(0, 5);
  return html`<${Modal} titulo="Pagamento" classe="pagamento" aoFechar=${fechar}>
    <div class="topo"><div><small>Total da venda</small><${Etiqueta} v=${v.total} classe="grande"/></div>${pags.length > 0 && html`<div class=${falta > 0 ? 'falta' : 'troco'}><small>${falta > 0 ? 'Falta' : troco ? 'Troco' : 'Pago'}</small><strong>${brl(Math.abs(falta) || pago)}</strong></div>`}</div>
    ${pags.length > 0 && html`<ul class="pagos">${pags.map((p, i) => html`<li><span>${FORMAS[p.forma]}</span><b>${brl(p.valor)}</b>${p.forma !== 'troca' && html`<button type="button" class="icone-so" aria-label=${'Tirar ' + FORMAS[p.forma]} onClick=${() => setPags(pags.filter((_, j) => j !== i))}><${Icone} n="fechar" t="18"/></button>`}</li>`)}</ul>`}
    ${falta > 0 && html`<div class="formas">${Object.keys(IC).map((f, i) => html`<button type="button" class=${forma === f ? 'ativo' : ''} onClick=${() => escolher(f)}><${Icone} n=${IC[f]} t="26"/>${FORMAS[f]}${E.pc && html`<kbd>${i + 1}</kbd>`}</button>`)}</div>`}
    ${forma && html`<form key=${forma} class="receber" onSubmit=${confirmar}><${Campo} rotulo=${forma === 'dinheiro' ? 'Dinheiro recebido' : 'Valor em ' + FORMAS[forma]} dica=${forma === 'fiado' ? `Na conta de ${cl?.nome}` : 'Para dividir, diminua o valor e escolha outra forma depois.'}><${FocoValor} v=${valor} mudar=${setValor} placeholder=${falta.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}/><//>
      ${forma === 'dinheiro' && html`<div class="rapidos">${sugestoes.map(x => html`<button type="button" class="botao" onClick=${() => setValor(x)}>${x === falta ? 'Exato' : brl(x)}</button>`)}</div>${valor > falta && html`<p class="troco-previsto">Troco <b>${brl(valor - falta)}</b></p>`}`}
      <button class="botao principal grande largo" disabled=${indo}>${(valor ?? falta) >= falta ? 'Concluir venda' : 'Somar e escolher outra forma'}${E.pc && html` <kbd>F2</kbd>`}</button></form>`}
    ${falta <= 0 && html`<button type="button" data-foco class="botao principal grande largo" disabled=${!pode || indo} onClick=${() => finalizar()}>Concluir venda${E.pc && html` <kbd>F2</kbd>`}</button>`}<//>`;
}
function FocoValor(p) { const r = useRef(); useLayoutEffect(() => { const i = r.current.querySelector('input'); i.focus(); i.select(); }, []); return html`<div ref=${r}><${Valor} ...${p}/></div>`; }

function Pronta({ v, fechar }) {
  const tel = cliente(v.cliente_id)?.telefone;
  return html`<${Modal} titulo="Venda concluída" classe="estreito pronta" aoFechar=${fechar} rodape=${html`<button type="button" class="botao principal grande largo" data-foco onClick=${fechar}>Nova venda</button>`}>
    <p class="centro">Venda ${v.numero}, ${brl(v.total)}</p>${v.troco > 0 && html`<div class="troco-grande"><span>Troco</span><${Etiqueta} v=${v.troco} classe="grande"/></div>`}
    <div class="dupla"><${Botao} n="imprimir" onClick=${() => imprimirRecibo(v)}>Imprimir recibo<//><${Botao} n="enviar" onClick=${() => mandar(textoRecibo(v), tel)}>Mandar recibo<//></div><//>`;
}
