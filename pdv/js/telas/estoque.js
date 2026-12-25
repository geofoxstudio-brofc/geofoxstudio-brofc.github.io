import { html, useState, E, brl, qtd, norm, aviso, tentar, perguntar, quando, uuid, r2, plural } from '../base.js';
import { Icone, Modal, Campo, Texto, Valor, Quantidade, Vazio, Selo, Botao, Lista, Titulo, Escolha, Busca, useConsulta, Espera, Leitor } from '../ui.js';
import { gravar, estoqueDe } from '../sessao.js';
import { estoqueBaixo } from './produtos.js';

const TIPOS = { venda: 'Venda', entrada: 'Entrada', saida: 'Saída', perda: 'Perda', inventario: 'Inventário', inicial: 'Estoque inicial', cancelamento: 'Venda cancelada', devolucao: 'Devolução' };
const guardam = () => [...E.produtos.values()].filter(p => p.ativo && p.controla && !p.base_id).sort((a, b) => a.nome.localeCompare(b.nome));
export function Estoque() {
  const [aba, setAba] = useState('saldo'), [b, setB] = useState(''), [mov, setMov] = useState(null), [ver, setVer] = useState(null), baixo = estoqueBaixo(), n = norm(b);
  const l = (aba === 'baixo' ? baixo : guardam()).filter(p => !b || norm(p.nome + (p.codigo || '')).includes(n)), valor = guardam().reduce((s, p) => s + Math.max(0, estoqueDe(p)) * (E.custos[p.id] || 0), 0);
  return html`<${Titulo} t="Estoque"><${Botao} onClick=${() => setMov({ tipo: 'perda' })}>Perda<//><${Botao} onClick=${() => setMov({ tipo: 'saida' })}>Saída<//><${Botao} tipo="principal" n="mais" onClick=${() => setMov({ tipo: 'entrada' })}>Entrada<//><//>
    <div class="filtros"><${Escolha} rotulo="Ver" v=${aba} mudar=${setAba} opcoes=${{ saldo: 'Saldo', baixo: `Baixo${baixo.length ? ' (' + baixo.length + ')' : ''}`, movs: 'Movimentos', contar: 'Inventário' }}/>${aba !== 'movs' && html`<${Busca} v=${b} mudar=${setB} dica="Nome ou código"/>`}</div>
    ${aba === 'movs' ? html`<${Movs}/>` : aba === 'contar' ? html`<${Inventario} busca=${n}/>` : html`${aba === 'saldo' && html`<p class="nota">Estoque a preço de custo: <b>${brl(valor)}</b></p>`}<${Lista} linhas=${l} abrir=${setVer} vazio=${html`<${Vazio} icone="certo" titulo=${aba === 'baixo' ? 'Nada em falta' : 'Nenhum produto com estoque'} texto=${aba === 'baixo' ? 'Defina em cada produto a quantidade para avisar.' : ''}/>`}
      colunas=${[{ t: 'Produto', v: p => html`<b>${p.nome}</b>` }, { t: 'Mínimo', num: 1, v: p => (p.estoque_min > 0 ? qtd(p.estoque_min) : '') }, { t: 'Custo', num: 1, v: p => brl(E.custos[p.id]) }, { t: 'Estoque', num: 1, v: p => html`<b class=${baixo.includes(p) ? 'ruim' : ''}>${qtd(estoqueDe(p))}</b>` }]} cartao=${p => html`<div class="entre"><strong>${p.nome}</strong><b class=${baixo.includes(p) ? 'ruim' : ''}>${qtd(estoqueDe(p))}</b></div>${p.estoque_min > 0 && html`<p>Avisar em ${qtd(p.estoque_min)}</p>`}`}/>`}
    ${mov && html`<${Mover} ...${mov} fechar=${() => setMov(null)}/>`}${ver && html`<${Modal} titulo=${ver.nome} aoFechar=${() => setVer(null)} rodape=${html`<${Botao} onClick=${() => setMov({ tipo: 'perda', p: ver })}>Perda<//><${Botao} onClick=${() => setMov({ tipo: 'saida', p: ver })}>Saída<//><${Botao} tipo="principal" onClick=${() => setMov({ tipo: 'entrada', p: ver })}>Entrada<//>`}><p>Estoque agora: <b>${qtd(estoqueDe(E.produtos.get(ver.id)))}</b></p><${Movs} produto=${ver.id}/><//>`}`;
}
function Movs({ produto = null }) {
  const [tipo, setTipo] = useState(''), q = useConsulta('pdv_estoque', { f: { produto, tipo: tipo || null } });
  return html`<div class="filtros"><select aria-label="Tipo" value=${tipo} onChange=${e => setTipo(e.target.value)}><option value="">Todos os movimentos</option>${Object.entries(TIPOS).map(([k, t]) => html`<option value=${k}>${t}</option>`)}</select></div><${Espera} q=${q}>${l => l.length ? html`<ul class="linhas">${l.map(m => html`<li><span><strong>${produto ? TIPOS[m.tipo] : m.produto}</strong><small>${produto ? '' : TIPOS[m.tipo] + ', '}${quando(m.quando)}${m.usuario ? ', ' + m.usuario : ''}${m.motivo ? '. ' + m.motivo : ''}</small></span><span class="num"><b class=${m.quantidade < 0 ? 'ruim' : 'bom'}>${m.quantidade > 0 ? '+' : ''}${qtd(m.quantidade)}</b><small>ficou ${qtd(m.saldo)}</small></span></li>`)}</ul>` : html`<p class="nota">Nenhum movimento ainda.</p>`}<//>`;
}
function Mover({ tipo, p: inicial, fechar }) {
  const [p, setP] = useState(inicial || null), [b, setB] = useState(''), [q, setQ] = useState(null), [custo, setCusto] = useState(null), [motivo, setMotivo] = useState(''), [cam, setCam] = useState(false), n = norm(b), [indo, setIndo] = useState(false);
  const T = { entrada: 'Entrada no estoque', saida: 'Saída do estoque', perda: 'Registrar perda' }[tipo], l = [...E.produtos.values()].filter(x => x.ativo && x.tipo !== 'dose' && (x.base_id || x.controla) && (!b || norm(x.nome + ' ' + (x.codigo || '')).includes(n))).sort((a, c) => a.nome.localeCompare(c.nome));
  const achar = c => { const x = [...E.produtos.values()].find(y => y.ativo && y.codigo === c.trim()); if (x) { setP(x); setB(''); } else aviso(`Código ${c} não cadastrado.`, 'erro'); };
  const f = async e => {
    e.preventDefault(); if (!(q > 0)) return aviso('Informe a quantidade.', 'erro'); if (tipo !== 'entrada' && !motivo.trim()) return aviso('Escreva o motivo.', 'erro');
    const d = { produto_id: p.id, tipo, qtd: q, motivo, custo: custo || null }, op = uuid();
    setIndo(true);
    try { await gravar('estoque_mover', d, { op }); }
    catch (x) { if (x.codigo !== 'PDV03') { aviso(x.message, 'erro'); return setIndo(false); } if (!(await perguntar({ titulo: 'O estoque vai ficar negativo', texto: x.message, botao: 'Registrar mesmo assim', perigo: true })) || !(await tentar(() => gravar('estoque_mover', { ...d, negativo: true })))) return setIndo(false); }
    aviso('Estoque atualizado'); if (inicial) fechar(); else { setP(null); setQ(null); setCusto(null); setMotivo(''); setIndo(false); }
  };
  return html`<${Modal} titulo=${T} aoFechar=${fechar}>${!p ? html`<div class="linha"><${Busca} v=${b} mudar=${setB} dica="Nome ou código" data-foco onKeyDown=${e => { if (e.key === 'Enter') { e.preventDefault(); /^\d{6,}$/.test(b.trim()) ? achar(b) : l[0] && setP(l[0]); } }}/><button type="button" class="botao so" aria-label="Ler código com a câmera" onClick=${() => setCam(true)}><${Icone} n="codigo"/></button></div><ul class="escolher">${l.slice(0, 50).map(x => html`<li><button type="button" onClick=${() => setP(x)}><strong>${x.nome}</strong><small>${qtd(estoqueDe(x))} em estoque</small></button></li>`)}</ul>`
    : html`<form onSubmit=${f}><p class="entre"><strong>${p.nome}</strong>${!inicial && html`<button type="button" class="link" onClick=${() => setP(null)}>Trocar produto</button>`}</p><div class="dupla"><${Campo} rotulo=${p.tipo === 'fardo' ? 'Quantos fardos' : 'Quantidade'}><${Quantidade} v=${q} mudar=${setQ} data-foco/><//>${tipo === 'entrada' && html`<${Campo} rotulo=${p.tipo === 'fardo' ? 'Custo de cada fardo' : 'Custo de cada um'} dica=${'Hoje: ' + brl(E.custos[p.id]) + '. Vazio mantém.'}><${Valor} v=${custo} mudar=${setCusto}/><//>`}</div>
      ${p.tipo === 'fardo' && q > 0 && html`<p class="nota">São ${qtd(q * p.consumo)} unidades de ${E.produtos.get(p.base_id)?.nome}.</p>`}<${Campo} rotulo=${tipo === 'entrada' ? 'Nota ou fornecedor' : 'Motivo'}><${Texto} v=${motivo} mudar=${setMotivo} placeholder=${{ entrada: 'Opcional', saida: 'Ex.: uso da loja', perda: 'Ex.: quebrou, venceu' }[tipo]}/><//><button class="botao principal largo grande" disabled=${indo}>${{ entrada: 'Registrar entrada', saida: 'Registrar saída', perda: 'Registrar perda' }[tipo]}</button></form>`}
    ${cam && html`<${Leitor} aoFechar=${() => setCam(false)} aoLer=${x => { setCam(false); achar(x); }}/>`}<//>`;
}
function Inventario({ busca }) {
  const [v, setV] = useState({}), [indo, setIndo] = useState(false), l = guardam().filter(p => !busca || norm(p.nome + (p.codigo || '')).includes(busca)), feitos = Object.entries(v).filter(([, x]) => x.n !== null && x.n !== undefined);
  const salvar = async () => {
    const dif = feitos.filter(([, x]) => x.n !== x.visto);
    if (!(await perguntar({ titulo: 'Salvar a contagem?', texto: `${plural(feitos.length, 'produto contado', 'produtos contados')}, ${dif.length} com diferença. O estoque será ajustado.`, botao: 'Ajustar estoque' }))) return;
    setIndo(true); if (await tentar(() => gravar('inventario', { itens: feitos.map(([id, x]) => ({ id, contado: x.n, visto: x.visto })), motivo: 'Contagem' }), 'Estoque ajustado')) setV({}); setIndo(false);
  };
  return html`<p class="nota">Escreva a quantidade contada de cada produto. O que ficar em branco não muda.</p><ul class="linhas inventario">${l.slice(0, 300).map(p => { const e = estoqueDe(p), x = v[p.id]; return html`<li key=${p.id}><span><strong>${p.nome}</strong><small>No sistema: ${qtd(e)}${x?.n !== undefined && x.n !== null && x.n !== x.visto ? `, diferença ${qtd(r2(x.n - x.visto))}` : ''}</small></span><${Quantidade} v=${x?.n} mudar=${n => setV({ ...v, [p.id]: { n, visto: x?.visto ?? e } })} aria-label=${'Contado de ' + p.nome} placeholder="Contado"/></li>`; })}</ul>
    ${l.length > 300 && html`<p class="nota">Mostrando 300 de ${l.length}. Use a busca para achar os outros.</p>`}${feitos.length > 0 && html`<div class="fixo-pe"><button type="button" class="botao principal grande largo" disabled=${indo} onClick=${salvar}>Salvar contagem de ${plural(feitos.length, 'produto', 'produtos')}</button></div>`}`;
}
