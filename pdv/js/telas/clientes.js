import { html, useState, useMemo, E, brl, norm, r2, uuid, aviso, admin, tentar, perguntar, FORMAS, quando, cfg, soma } from '../base.js';
import { Icone, Modal, Campo, Texto, Valor, Vazio, Selo, Botao, Lista, Titulo, useConsulta, Espera, Escolha, Etiqueta, Busca, Chave } from '../ui.js';
import { listaClientes, cliente, enfileirar, gravar, caixaAtual } from '../sessao.js';
import { mandar } from '../recibo.js';
import { EscolherCaixa } from './vender.js';

const tel = t => (t || '').replace(/\D/g, '');
export function FormCliente({ c = {}, fechar, pronto }) {
  const [d, setD] = useState({ limite: Number(cfg('limite_fiado', 0)), ...c }), m = (k, v) => setD({ ...d, [k]: v });
  const iguais = useMemo(() => { const n = norm(d.nome).trim(), t = tel(d.telefone); return listaClientes().filter(x => x.id !== c.id && ((t.length >= 8 && tel(x.telefone).endsWith(t.slice(-8))) || (n.length > 2 && norm(x.nome) === n))); }, [d.nome, d.telefone]);
  const f = async e => {
    e.preventDefault(); if (!d.nome?.trim()) return aviso('Escreva o nome do cliente.', 'erro');
    if (iguais.length && !(await perguntar({ titulo: 'Parece que este cliente já existe', motivos: iguais.map(x => `${x.nome}, ${x.telefone || 'sem telefone'}`), botao: 'Salvar mesmo assim' }))) return;
    const id = c.id || uuid(), dados = { id, nome: d.nome.trim(), telefone: d.telefone, endereco: d.endereco, observacao: d.observacao, ...(admin() && { limite: d.limite || 0, ativo: d.ativo !== false }) };
    if (await tentar(() => enfileirar('cliente_salvar', dados), 'Cliente salvo')) (pronto || fechar)(id);
  };
  return html`<${Modal} titulo=${c.id ? 'Editar cliente' : 'Novo cliente'} aoFechar=${fechar}><form onSubmit=${f}><${Campo} rotulo="Nome"><${Texto} v=${d.nome} mudar=${x => m('nome', x)} data-foco/><//><${Campo} rotulo="Telefone"><${Texto} v=${d.telefone} mudar=${x => m('telefone', x)} inputmode="tel" placeholder="(11) 99999-0000"/><//>
    ${iguais.length > 0 && html`<p class="nota alerta"><${Icone} n="alerta" t="18"/>Já cadastrado: ${iguais.map(x => x.nome + (x.telefone ? ' (' + x.telefone + ')' : '')).join(', ')}</p>`}<${Campo} rotulo="Endereço"><${Texto} v=${d.endereco} mudar=${x => m('endereco', x)}/><//>
    ${admin() && html`<${Campo} rotulo="Limite de fiado" dica="Acima disso o sistema pede o PIN do Admin."><${Valor} v=${d.limite} mudar=${x => m('limite', x)}/><//>`}<${Campo} rotulo="Observação"><${Texto} v=${d.observacao} mudar=${x => m('observacao', x)}/><//>
    ${admin() && c.id && html`<${Chave} v=${d.ativo !== false} mudar=${x => m('ativo', x)} rotulo="Cliente ativo" dica="Desligado, some das listas mas o histórico continua."/>`}<button class="botao principal largo">Salvar cliente</button></form><//>`;
}
export function Clientes() {
  const [b, setB] = useState(''), [f, setF] = useState('todos'), [ver, setVer] = useState(null), [novo, setNovo] = useState(false);
  const todos = listaClientes(), n = norm(b), t = tel(b), l = todos.filter(c => (f === 'todos' || (f === 'devem' ? c.saldo > 0 : c.saldo < 0)) && (!b || norm(c.nome).includes(n) || (t.length > 2 && tel(c.telefone).includes(t))));
  if (f === 'devem') l.sort((a, c) => c.saldo - a.saldo);
  return html`<${Titulo} t="Clientes"><${Botao} n="mais" tipo="principal" onClick=${() => setNovo(true)}>Novo cliente<//><//><div class="filtros"><${Busca} v=${b} mudar=${setB} dica="Nome ou telefone"/><${Escolha} rotulo="Mostrar" v=${f} mudar=${setF} opcoes=${{ todos: 'Todos', devem: 'Devem', credito: 'Com crédito' }}/></div>
    ${f === 'devem' && html`<p class="nota">Total a receber: <b>${brl(soma(l, c => c.saldo))}</b></p>`}
    <${Lista} linhas=${l} abrir=${c => setVer(c.id)} vazio=${html`<${Vazio} icone="clientes" titulo=${todos.length ? 'Nenhum cliente encontrado' : 'Nenhum cliente ainda'} texto=${todos.length ? '' : 'Cadastre quem compra fiado ou recebe entrega.'}/>`} colunas=${[{ t: 'Cliente', v: c => html`<b>${c.nome}</b>` }, { t: 'Telefone', v: c => c.telefone || '' }, { t: 'Endereço', v: c => c.endereco || '' }, { t: 'Limite', num: 1, v: c => brl(c.limite) }, { t: 'Situação', num: 1, v: Situacao }]}
      cartao=${c => html`<div class="entre"><strong>${c.nome}</strong>${Situacao(c)}</div><p>${c.telefone || 'Sem telefone'}</p>`}/>
    ${novo && html`<${FormCliente} fechar=${() => setNovo(false)}/>`}${ver && html`<${VerCliente} id=${ver} fechar=${() => setVer(null)}/>`}`;
}
const Situacao = c => (c.saldo > 0 ? html`<${Selo} tipo=${c.saldo > Number(c.limite) ? 'ruim' : 'alerta'}>Deve ${brl(c.saldo)}<//>` : c.saldo < 0 ? html`<${Selo} tipo="bom">Crédito ${brl(-c.saldo)}<//>` : html`<${Selo}>Em dia<//>`);
const TIPOS = { compra: 'Compra fiado', pagamento: 'Pagamento', cancelamento: 'Venda cancelada', devolucao: 'Devolução', saldo_anterior: 'Saldo anterior' };
function VerCliente({ id, fechar }) {
  const c = cliente(id), q = useConsulta('pdv_extrato', { p_cliente: id }), [p, setP] = useState(null), naFila = E.fila.filter(f => f.op.dados.cliente_id === id && (f.op.tipo === 'fiado_receber' || f.op.dados.pagamentos?.some(x => x.forma === 'fiado')));
  if (!c) return null;
  const cobrar = () => mandar(`Olá, ${c.nome.split(' ')[0]}! Aqui é da ${E.loja.nome}. Seu saldo em aberto é de ${brl(c.saldo)}. Quando puder acertar, estamos à disposição.`, c.telefone);
  return html`<${Modal} titulo=${c.nome} aoFechar=${fechar} rodape=${html`<${Botao} n="lapis" onClick=${() => setP('editar')}>Editar<//>${c.saldo > 0 && html`<${Botao} n="enviar" onClick=${cobrar}>Lembrar<//>`}<${Botao} tipo="principal" n="dinheiro" onClick=${() => setP(caixaAtual() ? 'receber' : 'caixa')}>${c.saldo > 0 ? 'Receber' : 'Adicionar crédito'}<//>`}>
    <div class="topo"><div><small>${c.saldo > 0 ? 'Deve' : c.saldo < 0 ? 'Tem de crédito' : 'Situação'}</small><${Etiqueta} v=${Math.abs(c.saldo)} classe="grande"/></div><div><small>Limite de fiado</small><strong>${brl(c.limite)}</strong></div></div><p>${[c.telefone, c.endereco, c.observacao].filter(Boolean).join('. ')}</p>
    <h3>Extrato</h3>${naFila.length > 0 && html`<p class="nota">${naFila.length} lançamento${naFila.length > 1 ? 's' : ''} deste aparelho esperando envio.</p>`}
    <${Espera} q=${q}>${l => l.length ? html`<ul class="linhas">${l.map(m => html`<li><span><strong>${TIPOS[m.tipo] || m.tipo}${m.forma && m.tipo === 'pagamento' ? ' em ' + FORMAS[m.forma] : ''}</strong><small>${quando(m.quando)}${m.usuario ? ', ' + m.usuario : ''}${m.observacao ? '. ' + m.observacao : ''}</small></span><span class="num"><b class=${m.valor > 0 ? 'ruim' : 'bom'}>${m.valor > 0 ? '+' : ''}${brl(m.valor)}</b><small>saldo ${brl(m.saldo)}</small></span></li>`)}</ul>` : html`<p class="nota">Nenhum lançamento ainda.</p>`}<//>
    ${p === 'editar' && html`<${FormCliente} c=${c} fechar=${() => setP(null)}/>`}${p === 'receber' && html`<${Receber} c=${c} fechar=${() => setP(null)}/>`}${p === 'caixa' && html`<${EscolherCaixa} fechar=${() => setP(caixaAtual() ? 'receber' : null)}/>`}<//>`;
}
function Receber({ c, fechar }) {
  const [v, setV] = useState(c.saldo > 0 ? c.saldo : null), [forma, setForma] = useState('dinheiro'), [obs, setObs] = useState('');
  const f = async e => {
    e.preventDefault(); if (!(v > 0)) return aviso('Informe o valor recebido.', 'erro');
    if (await tentar(() => enfileirar('fiado_receber', { id: uuid(), cliente_id: c.id, caixa_id: E.caixaId, valor: v, forma, observacao: obs }), 'Pagamento registrado')) fechar();
  };
  const resta = r2(c.saldo - (v || 0));
  return html`<${Modal} titulo=${'Receber de ' + c.nome} classe="estreito" aoFechar=${fechar}><form onSubmit=${f}><${Campo} rotulo="Valor recebido" dica=${resta > 0 ? `Vai continuar devendo ${brl(resta)}.` : resta < 0 ? `Fica com crédito de ${brl(-resta)}.` : 'Quita a dívida.'}><${Valor} v=${v} mudar=${setV} data-foco/><//>
    <${Escolha} rotulo="Forma" v=${forma} mudar=${setForma} opcoes=${{ dinheiro: 'Dinheiro', pix: 'Pix', debito: 'Débito', credito: 'Crédito' }}/><${Campo} rotulo="Observação"><${Texto} v=${obs} mudar=${setObs}/><//><button class="botao principal largo grande">Registrar recebimento</button></form><//>`;
}
