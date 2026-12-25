// Moldura do aplicativo: menus, estado da sincronização e troca de telas.
import { html, render, useState, useE, E, mudar, ir, admin, plural, aviso, quando, iso, baixar, nativo, local, useErrorBoundary, tentar } from './base.js';
import { Icone, Logo, Pessoa, Perguntas, Avisos, Modal, Vazio, Botao } from './ui.js';
import { iniciar, bloquear, sincronizar } from './sessao.js';
import { kv, modo } from './banco.js';
import { BoasVindas, Perfis, AcharPc, conectarPorLink, trocarModo } from './telas/entrada.js';
import { Inicio } from './telas/inicio.js';
import { Vender } from './telas/vender.js';
import { Historico } from './telas/historico.js';
import { Produtos, estoqueBaixo } from './telas/produtos.js';
import { Estoque } from './telas/estoque.js';
import { Clientes } from './telas/clientes.js';
import { Contas } from './telas/contas.js';
import { Caixa } from './telas/caixa.js';
import { Relatorios } from './telas/relatorios.js';
import { Dispositivos } from './telas/dispositivos.js';
import { Ajustes, copiaCompleta } from './telas/ajustes.js';

const TELAS = { inicio: ['Início', Inicio], vender: ['Vender', Vender], caixa: ['Caixa', Caixa], historico: ['Histórico', Historico], produtos: ['Produtos', Produtos], clientes: ['Clientes', Clientes], estoque: ['Estoque', Estoque, 1], contas: ['Contas a pagar', Contas, 1], relatorios: ['Relatórios', Relatorios, 1], dispositivos: ['Conectar dispositivos', Dispositivos, 1], ajustes: ['Ajustes', Ajustes] };
const pode = k => TELAS[k] && (!TELAS[k][2] || admin()) && (k !== 'ajustes' || admin() || !E.eu?.sem_pin); // para o vendedor, Ajustes só serve para trocar o PIN
const sem = local ? 'Sem o PC da loja' : 'Sem internet';
const marca = k => (k === 'contas' && E.contas?.vencidas) || (k === 'estoque' && estoqueBaixo().length) || 0;

function Nuvem({ curto }) {
  const [ver, setVer] = useState(false), n = E.fila.length, erros = E.fila.filter(f => f.erro), [i, t, c] = erros.length ? ['alerta', plural(erros.length, 'item com problema', 'itens com problema'), 'ruim'] : !E.online ? ['semnuvem', n ? `${sem}, ${n} para enviar` : sem, 'alerta'] : n ? ['girar', `Enviando ${n}`, 'alerta'] : E.falha ? ['alerta', 'Falha ao sincronizar', 'ruim'] : ['nuvem', local ? 'Tudo salvo' : 'Tudo salvo na nuvem', ''];
  const NOMES = { venda: 'Venda', caixa_abrir: 'Abertura de caixa', caixa_fechar: 'Fechamento de caixa', caixa_mov: 'Sangria ou suprimento', cliente_salvar: 'Cliente', fiado_receber: 'Recebimento de fiado', pedido_salvar: 'Pedido em aberto', pedido_descartar: 'Pedido descartado' };
  return html`<button type="button" class=${'nuvem ' + c} aria-label=${t} onClick=${() => setVer(true)}><${Icone} n=${i} t="18"/>${!curto && html`<span>${t}</span>`}${curto && n > 0 && html`<b class="conta">${n}</b>`}</button>
    ${ver && html`<${Modal} titulo="Sincronização" classe="estreito" aoFechar=${() => setVer(false)} rodape=${html`${erros.length > 0 && html`<${Botao} n="baixar" onClick=${() => baixar(`pendentes ${iso()}.json`, JSON.stringify(E.fila.map(f => ({ ...f.op, erro: f.erro })), null, 1), 'application/json')}>Baixar pendentes<//>`}<${Botao} tipo="principal" n="girar" onClick=${() => sincronizar()}>Sincronizar agora<//>`}>
      <p>${n ? `${plural(n, 'registro está guardado', 'registros estão guardados')} neste aparelho e ${n === 1 ? 'será enviado' : 'serão enviados'} quando houver ${local ? 'conexão com o PC da loja' : 'internet'}. Pode fechar e abrir de novo: nada se perde.` : E.online ? `Tudo que foi feito neste aparelho já está ${!local ? 'na nuvem' : E.servidorAqui ? 'guardado neste PC' : 'no PC da loja'}.` : sem + '. Pode continuar vendendo.'}</p>${E.falha && html`<p class="nota alerta">${E.falha}</p>`}
      <ul class="linhas">${E.fila.map(f => html`<li key=${f.n}><span><strong>${NOMES[f.op.tipo]} ${f.op.dados.numero || f.op.dados.nome || ''}</strong><small>${quando(f.op.quando)}</small>${f.erro && html`<small class="ruim">${f.erro}</small>`}</span></li>`)}</ul><${AcharPc}/>${E.ultimaSinc && html`<p class="nota">Última sincronização: ${quando(E.ultimaSinc).toLowerCase()}.</p>`}<//>`}`;
}
const Item = ({ k, fechar }) => { const n = marca(k); return html`<a href=${'#' + k} class=${E.rota === k ? 'ativo' : ''} aria-current=${E.rota === k ? 'page' : null} onClick=${fechar}><${Icone} n=${k}/><span>${TELAS[k][0]}</span>${n > 0 && html`<b class="conta">${n}</b>`}</a>`; };

function Aberto() {
  const [mais, setMais] = useState(false), rota = pode(E.rota) ? E.rota : 'inicio', Tela = TELAS[rota][1], lista = Object.keys(TELAS).filter(pode), baixo = ['inicio', 'vender', 'caixa', 'historico'];
  const tela = html`<${Protegida} key=${rota}><${Tela}/><//>`, sair = () => bloquear();
  if (E.pc) return html`<div class="pc"><aside class="lateral"><div class="loja"><${Logo} t="44"/><strong>${E.loja.nome}</strong></div><nav aria-label="Menu">${lista.map(k => html`<${Item} key=${k} k=${k}/>`)}</nav><${Nuvem}/><button type="button" class="eu" onClick=${sair}><${Pessoa} u=${E.eu} t="40"/><span><strong>${E.eu.nome}</strong><small>Trocar usuário</small></span></button></aside><main key=${rota} class=${'tela r-' + rota}>${tela}</main></div>`;
  return html`<div class="cel"><header class="topo-cel"><${Logo} t="36"/><strong>${E.loja.nome}</strong><${Nuvem} curto/><button type="button" class="eu" aria-label=${'Trocar usuário. Agora: ' + E.eu.nome} onClick=${sair}><${Pessoa} u=${E.eu} t="36"/></button></header><main key=${rota} class=${'tela r-' + rota}>${tela}</main>
    <nav class="inferior" aria-label="Menu">${baixo.map(k => html`<${Item} key=${k} k=${k}/>`)}<button type="button" class=${!baixo.includes(rota) ? 'ativo' : ''} onClick=${() => setMais(true)}><${Icone} n="menu"/><span>Mais</span>${lista.some(k => !baixo.includes(k) && marca(k)) && html`<b class="conta">!</b>`}</button></nav>
    ${mais && html`<${Modal} titulo="Mais" aoFechar=${() => setMais(false)}><nav class="grade-menu">${lista.filter(k => !baixo.includes(k)).map(k => html`<${Item} key=${k} k=${k} fechar=${() => setMais(false)}/>`)}</nav><button type="button" class="botao largo" onClick=${() => { setMais(false); sair(); }}><${Icone} n="trocar"/><span>Trocar usuário</span></button><//>`}</div>`;
}
/** Se uma tela der erro, mostra como continuar em vez de deixar tudo parado. */
function Protegida({ children }) {
  const [erro, limpar] = useErrorBoundary(e => console.error(e));
  return erro ? html`<${Vazio} icone="alerta" titulo="Esta tela teve um problema" texto="Seus dados estão guardados. Abra de novo para continuar."><${Botao} tipo="principal" onClick=${limpar}>Abrir de novo<//><//>` : children;
}
function App() {
  useE();
  return html`${E.outraAba ? html`<main class="entrada boas"><div class="cartao"><h1>O sistema está aberto em outra janela</h1><p>Para não misturar vendas, use uma janela por aparelho.</p><${Botao} tipo="principal largo" onClick=${() => location.reload()}>Usar nesta janela<//></div></main>`
    : E.erroGeral ? html`<main class="entrada boas"><div class="cartao"><h1>Não consegui abrir</h1><p>${E.erroGeral}</p><${Botao} tipo="principal largo" onClick=${() => location.reload()}>Tentar de novo<//>${modo() === 'demo' && html`<${Botao} tipo="largo" onClick=${() => trocarModo(null)}>Sair da demonstração<//>`}</div></main>`
    : { carregando: html`<main class="entrada boas"><${Logo} t="120"/><p role="status">${modo() === 'demo' ? 'Preparando a demonstração…' : 'Abrindo…'}</p></main>`, perfis: html`<${Protegida} key="perfis"><${Perfis}/><//>`, aberto: E.eu && html`<${Protegida} key="aberto"><${Aberto}/><//>` }[E.fase] || html`<${BoasVindas}/>`}<${Perguntas}/><${Avisos}/>`;
}

// Link de conexão com o aplicativo já aberto: começa de novo, já com o link.
addEventListener('hashchange', () => { if (location.hash.startsWith('#conectar=')) location.reload(); else mudar({ rota: location.hash.slice(1) || 'inicio' }); });
// Segurar o dedo não abre menu nem seleciona, a não ser onde se escreve.
addEventListener('contextmenu', e => { if (E.toque && !e.target.closest?.('input, textarea, .codigo')) e.preventDefault(); });
addEventListener('beforeinstallprompt', e => { e.preventDefault(); mudar({ instalar: e }); });
// Ao entrar: volta para a venda em andamento e faz a cópia do dia, se estiver ligada.
let antes;
const vigiar = () => {
  if (E.eu?.id === antes) return; antes = E.eu?.id; if (!E.eu) return;
  if (E.carrinho?.itens.length) { ir('vender'); aviso('Venda em andamento recuperada'); }
  if (admin() && modo() !== 'demo') setTimeout(async () => { if (E.online && admin() && (local ? !E.servidorAqui && (await kv('copia_auto')) !== false && Date.now() - ((await kv('copia_em')) || 0) > 3 * 36e5 : (await kv('copia_auto')) && (await kv('ultima_copia')) !== iso())) copiaCompleta(true).catch(() => {}); }, 8000);
};
function Vigia() { useE(); vigiar(); return null; }

async function comecar() {
  // Uma janela por vez: a mais nova assume e a antiga avisa. Os aplicativos só têm uma janela. Se o navegador demorar, abre assim mesmo.
  if (!nativo && navigator.locks) await new Promise(ok => setTimeout(ok, 2000) && navigator.locks.request('tampinha-' + (modo() || 'loja'), { steal: true }, () => { ok(); return new Promise(() => {}); }).catch(e => { ok(); if (e.name === 'AbortError') { bloquear(); mudar({ outraAba: true }); } }));
  mudar({ rota: location.hash.startsWith('#conectar') ? 'inicio' : location.hash.slice(1) || 'inicio' });
  render(html`<${App}/><${Vigia}/>`, document.getElementById('app'));
  try { if (modo() === 'demo') { await new Promise(r => setTimeout(r, 60)); await (await import('./demo.js')).preparar(); } await iniciar(); await conectarPorLink(); } catch (e) { console.error(e); mudar({ erroGeral: modo() === 'demo' && nativo?.salvarParte ? 'A demonstração precisa do "Android System WebView" atualizado. Atualize na Play Store e tente de novo.' : e.message || String(e) }); }
}
comecar();

/** Botão Voltar do Android: fecha a janela aberta, sai da subtela e depois volta ao Início. */
window.tampinhaVoltar = () => {
  const d = [...document.querySelectorAll('dialog[open]')].at(-1);
  if (d) { d.dispatchEvent(new Event('cancel', { cancelable: true })); return true; }
  const v = document.querySelector('[data-voltar]');
  if (v) { v.click(); return true; }
  if (E.fase === 'aberto' && E.rota !== 'inicio') { ir('inicio'); return true; }
  return false;
};

if (!nativo && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').then(r => {
    setInterval(() => r.update().catch(() => {}), 3600000);
    // Versão nova: entra sozinha só na tela de PIN, nunca no meio de uma venda.
    const pronta = () => { const t = setInterval(() => { if (r.waiting && E.fase !== 'aberto') { clearInterval(t); r.waiting.postMessage('assumir'); } }, 2000); };
    if (r.waiting) pronta(); r.addEventListener('updatefound', () => r.installing?.addEventListener('statechange', e => e.target.state === 'installed' && navigator.serviceWorker.controller && pronta()));
  }).catch(() => {});
  let tinha = !!navigator.serviceWorker.controller; navigator.serviceWorker.addEventListener('controllerchange', () => { if (tinha && E.fase !== 'aberto') location.reload(); tinha = true; });
}
