// Tudo que vem antes de abrir o sistema: conectar o aparelho, escolher a pessoa e digitar o PIN.
import { html, useState, useEffect, E, mudar, aviso, tentar, plural, local, nativo } from '../base.js';
import { Icone, Tampinha, Pessoa, Pin, Campo, Texto, Botao, Leitor } from '../ui.js';
import { entrar, registrarAparelho, situacao, desconectar, errosPin } from '../sessao.js';
import { rpc, loja, definirServidor, servidor } from '../nuvem.js';
import { modo, guardar } from '../banco.js';

const nomeAparelho = () => (/iPhone/.test(navigator.userAgent) ? 'iPhone' : /iPad/.test(navigator.userAgent) ? 'iPad' : /Android/.test(navigator.userAgent) ? 'Celular Android' : 'Computador');
export function trocarModo(m) { try { m ? localStorage.setItem('pdv_modo', m) : localStorage.removeItem('pdv_modo'); } catch {} location.hash = ''; location.reload(); }
const Marca = ({ t = 72 }) => html`<div class="marca"><${Tampinha} texto="T" t=${t}/><span>Tampinha</span></div>`;
const Cena = ({ children, classe = '' }) => html`<main class=${'entrada ' + classe}>${children}</main>`;

export function BoasVindas() {
  const [passo, setPasso] = useState(null), [lendo, setLendo] = useState(false), [d, setD] = useState({ link: '', url: '', chave: '', codigo: '', loja: '', nome: '', pin: '', pin2: '', aparelho: nomeAparelho() }), [achados, setAchados] = useState([]), [falha, setFalha] = useState(''), [indo, setIndo] = useState(false), m = (k, v) => setD(x => ({ ...x, [k]: v }));
  const p = passo || { instalar: 'instalar', conectar: 'conectar', procurar: 'procurando' }[E.fase] || 'inicio', noPc = !!nativo?.loja;
  useEffect(() => { if (E.fase === 'procurar') buscar(); }, [E.fase]);
  const fazer = f => async e => { e.preventDefault(); setIndo(true); await tentar(f); setIndo(false); };
  // ---------- aplicativos: acha o PC da loja sozinho. Se não houver nenhum e este for um PC, a loja nasce aqui.
  const buscar = async () => {
    if (E.servidorAqui) return setPasso(await situacao());
    setPasso('procurando'); const l = await loja.procurar(); setAchados(l);
    if (l.length === 1) return escolher(l[0]);
    l.length ? setPasso('lista') : noPc ? criarAqui() : setPasso('nada');
  };
  const escolher = async x => { E.servidorAqui = false; await loja.apontar(x); setAchados([x]); setPasso('conectar'); };
  const criarAqui = async () => {
    setPasso('preparando'); const r = await loja.criar(); if (r.erro) { setFalha(r.erro); return setPasso('falhou'); }
    E.servidorAqui = true; window.PDV.codigo = r.codigo; m('aparelho', 'PC da loja'); setPasso(r.instalada ? 'conectar' : 'instalar');
  };
  const restaurar = async () => {
    const r = await loja.restaurar(d.copia, d.pin, d.aparelho), j = JSON.parse(r.texto); if (r.status !== 200) throw new Error(j.message);
    E.servidorAqui = true; await registrarAparelho(j); aviso('Loja recuperada');
  };
  const servidorOk = async () => {
    // No iPhone o app instalado não herda a conexão do Safari: aceita colar o link do Admin aqui.
    if (d.url.includes('#conectar=')) return conectarCom(d.url);
    if (!/^https?:\/\/[^\s/]+/.test(d.url.trim())) throw new Error('O endereço começa com https:// e termina com supabase.co');
    definirServidor({ url: d.url, chave: d.chave }); const r = await rpc('pdv_situacao'); await guardar('servidor', servidor()); setPasso(r.instalada ? 'conectar' : 'instalar');
  };
  const instalar = async () => {
    if (d.pin !== d.pin2) throw new Error('Os dois PINs não são iguais.');
    await registrarAparelho(await rpc('pdv_instalar', { p_codigo: d.codigo || window.PDV.codigo, p_loja: d.loja, p_nome: d.nome, p_pin: d.pin, p_aparelho: d.aparelho }));
  };
  const conectar = async () => registrarAparelho(await rpc('pdv_conectar', { p_codigo: d.codigo, p_aparelho: d.aparelho }));
  const conectarPin = async () => {
    if ((await situacao()) === 'instalar') return setPasso('instalar'); // abriu sem internet antes de a loja existir
    const r = await rpc('pdv_conectar_pin', { p_pin: d.pin, p_aparelho: d.aparelho }); m('pin', '');
    if (r.erro) throw new Error(errosPin(r)); await registrarAparelho(r);
  };
  const pronto = local || !!window.PDV.url, link = (t, f, x = {}) => html`<button type="button" class="link" onClick=${f} ...${x}>${t}</button>`, demo = pronto && html`<button type="button" class="link" onClick=${() => trocarModo('demo')}>Ver a demonstração</button>`;
  const c = (k, r, x = {}) => html`<${Campo} rotulo=${r} dica=${x.dica}><${Texto} v=${d[k]} mudar=${v => m(k, v)} ...${{ ...x, dica: undefined }}/><//>`, pin = { type: 'password', inputmode: 'numeric', maxlength: 6 };
  return html`<${Cena} classe="boas"><${Marca}/>${{
    inicio: html`<div class="cartao"><h1>O caixa da sua loja, no PC e no celular</h1><p>Experimente com dados de exemplo ou comece a usar de verdade.</p><${Botao} tipo="principal grande largo" onClick=${() => trocarModo('demo')}>Ver a demonstração<//><${Botao} tipo="grande largo" onClick=${() => setPasso('servidor')}>Usar na minha loja<//><${Botao} tipo="grande largo" onClick=${() => setPasso('ligar')}>Conectar à loja<//><p class="nota centro">Conectar à loja é para o segundo aparelho em diante.</p></div>`,
    procurando: html`<div class="cartao centro"><h1>Procurando a loja</h1><p>Vendo se há um PC da loja neste Wi-Fi…</p><div class="roda"><${Icone} n="girar" t="40"/></div></div>`,
    preparando: html`<div class="cartao centro"><h1>Preparando este PC</h1><p>É só na primeira vez e leva menos de um minuto.</p><div class="roda"><${Icone} n="girar" t="40"/></div></div>`,
    falhou: html`<div class="cartao"><h1>Não consegui preparar este PC</h1><p class="nota alerta">${falha}</p><${Botao} tipo="principal grande largo" onClick=${criarAqui}>Tentar de novo<//>${demo}</div>`,
    lista: html`<div class="cartao"><h1>Qual é a sua loja?</h1>${achados.map(x => html`<${Botao} tipo="grande largo" onClick=${() => escolher(x)}>${x.nome}<//>`)}${noPc && link('Criar uma loja neste PC', criarAqui)}</div>`,
    nada: html`<div class="cartao"><h1>Não achei o PC da loja</h1><ol class="passos"><li>No PC da loja, instale e abra o Tampinha. A loja é criada lá.</li><li>Ligue este celular no mesmo Wi-Fi do PC.</li><li>Toque em Procurar de novo.</li></ol><${Botao} tipo="principal grande largo" onClick=${buscar}>Procurar de novo<//>${link('Ler o quadrado da tela do PC', () => setPasso('ligar'))}${demo}</div>`,
    restaurar: html`<form class="cartao" onSubmit=${fazer(restaurar)}><h1>Trazer a loja de uma cópia</h1><p>Volta tudo: produtos, vendas, fiado, pessoas e os celulares já conectados. Não use mais o PC antigo depois disso.</p><${Campo} rotulo="Arquivo da cópia (termina em .tampinha)"><input type="file" onChange=${async e => m('copia', (await e.target.files[0]?.text()) || '')}/><//>${c('pin', 'PIN do Admin', pin)}<button class="botao principal grande largo" disabled=${indo || !d.copia}>${indo ? 'Trazendo…' : 'Trazer a loja'}</button>${link('Voltar', () => setPasso('instalar'), { 'data-voltar': true })}</form>`,
    ligar: html`<form class="cartao" onSubmit=${fazer(async () => conectarCom(d.link))}><h1>Conectar à loja</h1><p>No ${local ? 'PC da loja' : 'aparelho que já funciona'}, o Admin abre Ajustes, Aparelhos, Conectar aparelho.</p><${Botao} tipo="principal grande largo" n="camera" onClick=${() => setLendo(true)}>Ler o quadrado com a câmera<//>${c('link', 'Ou cole aqui o link copiado')}<button class="botao grande largo" disabled=${indo}>${indo ? 'Conectando…' : 'Conectar'}</button><button type="button" class="link" data-voltar onClick=${() => setPasso(!local ? 'inicio' : achados.length ? 'conectar' : 'nada')}>Voltar</button>${lendo && html`<${Leitor} qr aoFechar=${() => setLendo(false)} aoLer=${t => { setLendo(false); tentar(() => conectarCom(t)); }}/>`}</form>`,
    servidor: html`<form class="cartao" onSubmit=${fazer(servidorOk)}><h1>Ligar ao banco de dados</h1><p>Estes dois dados estão no Supabase, no botão Connect do projeto. Se a loja já existe, cole no primeiro campo o link do Admin.</p>${c('url', 'Endereço do projeto (Project URL)', { placeholder: 'https://abc123.supabase.co', inputmode: 'url' })}${c('chave', 'Chave pública (publishable ou anon)')}<button class="botao principal grande largo" disabled=${indo}>${indo ? 'Conferindo…' : 'Continuar'}</button><button type="button" class="link" data-voltar onClick=${() => setPasso('inicio')}>Voltar</button></form>`,
    instalar: html`<form class="cartao" onSubmit=${fazer(instalar)}><h1>Criar a loja</h1>${!window.PDV.codigo && c('codigo', 'Código de instalação', { dica: 'Apareceu no Supabase depois de rodar o arquivo SQL.', autocapitalize: 'characters' })}${c('loja', 'Nome da loja')}${c('nome', 'Seu nome (Admin)')}<div class="dupla">${c('pin', 'PIN de 6 números', pin)}${c('pin2', 'Repita o PIN', pin)}</div>${!noPc && c('aparelho', 'Nome deste aparelho', { dica: 'Ex.: PC do balcão' })}<button class="botao principal grande largo" disabled=${indo}>${indo ? 'Criando…' : 'Criar loja'}</button>${noPc && link('A loja já existe em outro PC', buscar)}${noPc && link('Trazer a loja de uma cópia de segurança', () => setPasso('restaurar'))}${demo}</form>`,
    conectar: html`<form class="cartao" onSubmit=${fazer(conectarPin)}><h1>Primeira vez neste aparelho</h1><p>${achados[0] ? `Achei a loja ${achados[0].nome} neste Wi-Fi. ` : ''}O Admin digita o PIN dele uma vez. Depois, cada um entra com o próprio.</p>${c('pin', 'PIN do Admin', pin)}${c('aparelho', 'Nome deste aparelho', { dica: 'Ex.: PC do balcão' })}<button class="botao principal grande largo" disabled=${indo}>${indo ? 'Entrando…' : 'Continuar'}</button>${!E.servidorAqui && link(local ? 'Ler o quadrado da tela do PC' : 'Usar um código', () => setPasso(local ? 'ligar' : 'codigo'))}${noPc && !E.servidorAqui && link('Criar outra loja neste PC', criarAqui)}${demo}</form>`,
    codigo: html`<form class="cartao" onSubmit=${fazer(conectar)}><h1>Conectar este aparelho</h1><p>Peça ao Admin: Ajustes, Aparelhos, Conectar aparelho.</p>${c('codigo', 'Código de 8 letras e números', { autocapitalize: 'characters' })}${c('aparelho', 'Nome deste aparelho')}<button class="botao principal grande largo" disabled=${indo}>${indo ? 'Conectando…' : 'Conectar'}</button><button type="button" class="link" data-voltar onClick=${() => setPasso(null)}>Voltar</button></form>`,
  }[p]}<//>`;
}
async function conectarCom(texto) {
  const i = (texto || '').indexOf('#conectar='); if (i < 0) throw new Error('Este não é o quadrado de conexão do Tampinha.');
  history.replaceState(null, '', texto.slice(i).trim()); await conectarPorLink();
}
/** Link do QR code: #conectar=... */
export async function conectarPorLink() {
  const x = location.hash.match(/^#conectar=([\w-]+)/)?.[1]; if (!x) return false;
  history.replaceState(null, '', location.pathname);
  if (E.aparelho) { aviso('Este aparelho já está conectado.', 'alerta'); return false; }
  if (modo() === 'demo') { aviso('Na demonstração o link não conecta outro aparelho.', 'alerta'); return false; }
  try {
    const d = JSON.parse(atob(x.replace(/-/g, '+').replace(/_/g, '/'))); if (local) { if (!d.d) throw new Error('Este quadrado é de outra versão do Tampinha.'); await loja.apontar({ ips: d.i, porta: d.p, digital: d.d }); } else definirServidor({ url: d.u, chave: d.k });
    await registrarAparelho(await rpc('pdv_conectar', { p_codigo: d.c, p_aparelho: nomeAparelho() })); aviso('Aparelho conectado'); return true;
  } catch (e) { mudar({ fase: local ? 'procurar' : 'conectar' }); aviso(e.message, 'erro'); return true; }
}

export function Perfis() {
  const [u, setU] = useState(null), [esp, setEsp] = useState(false), [erro, setErro] = useState(''), [esq, setEsq] = useState(false), l = E.usuarios.filter(x => x.ativo !== false), [agora, setAgora] = useState(new Date());
  useEffect(() => { const t = setInterval(() => setAgora(new Date()), 10000); return () => clearInterval(t); }, []);
  const pes = l.find(x => x.id === u) || (l.length === 1 ? l[0] : null);
  const ok = async pin => { setEsp(true); setErro(''); try { await entrar(pes.id, pin); mudar({ motivoBloqueio: null }); } catch (e) { setErro(e.message); navigator.vibrate?.(200); } setEsp(false); };
  if (E.emergencia) return html`<${Cena} classe="boas"><${Marca}/><div class="cartao"><h1>Guarde este código</h1><p>Ele só serve se um dia você esquecer o PIN do Admin. Tire uma foto ou anote fora do balcão.</p><p class="codigo">${E.emergencia.slice(0, 4)} ${E.emergencia.slice(4)}</p><${Botao} tipo="principal grande largo" onClick=${() => mudar({ emergencia: null })}>Já guardei<//></div><//>`;
  if (esq && pes) return html`<${Esqueci} u=${pes} voltar=${() => setEsq(false)}/>`;
  if (E.removido) return html`<${Cena} classe="boas"><${Marca}/><div class="cartao"><h1>Aparelho desconectado</h1><p>Um Admin desconectou este aparelho. Para usar de novo, peça um código novo.</p>${E.fila.length > 0 && html`<p class="nota alerta">Há ${plural(E.fila.length, 'registro', 'registros')} neste aparelho que não chegaram ${local ? 'ao PC da loja' : 'à nuvem'}. Fale com o Admin antes de continuar.</p>`}<${Botao} tipo="principal largo" onClick=${() => desconectar()}>Limpar e conectar de novo<//></div><//>`;
  return html`<${Cena}><div class="fachada"><p class="relogio">${agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</p><h1>${E.loja?.nome || 'Tampinha'}</h1><p>${agora.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
      ${E.fila.length > 0 && html`<p class="pendente"><${Icone} n="semnuvem" t="18"/>${plural(E.fila.length, 'registro guardado', 'registros guardados')} aqui, esperando ${local ? 'o PC da loja' : 'a internet'}</p>`}${!E.online && html`<p class="pendente"><${Icone} n="semnuvem" t="18"/>${!local ? 'Sem internet' : E.servidorAqui ? 'O banco deste PC está abrindo' : 'Sem conexão com o PC da loja'}. Dá para entrar e vender normalmente.</p>`}</div>
    <div class="balcao">${E.motivoBloqueio && html`<p class="nota">${E.motivoBloqueio}</p>`}${pes ? html`<div class="digitar"><${Pessoa} u=${pes} t="104"/><h2>${pes.nome}</h2><p class=${erro ? 'erro' : ''} role="status">${erro || 'Digite seu PIN'}</p><${Pin} key=${pes.id} aoEnviar=${ok} esperando=${esp}/>${pes.papel === 'admin' && modo() !== 'demo' && html`<button type="button" class="link" onClick=${() => setEsq(true)}>Esqueci o PIN</button>`}${l.length > 1 && html`<button type="button" class="link" data-voltar onClick=${() => { setU(null); setErro(''); }}>Não sou ${pes.nome.split(' ')[0]}</button>`}</div>`
      : html`<h2>Quem vai usar?</h2><div class="pessoas grandes">${l.map(x => html`<button type="button" key=${x.id} onClick=${() => setU(x.id)}><${Pessoa} u=${x} t="112"/>${x.nome}</button>`)}</div>`}
      ${modo() === 'demo' && html`<p class="nota centro">Demonstração. PIN da Ana (Admin): 246810. PIN do Bruno (vendedor): 1234.<br/><button type="button" class="link" onClick=${() => trocarModo(null)}>Sair da demonstração</button></p>`}</div><//>`;
}
function Esqueci({ u, voltar }) {
  const [d, setD] = useState({ codigo: '', pin: '', pin2: '' }), [indo, setIndo] = useState(false), c = (k, r, x = {}) => html`<${Campo} rotulo=${r}><${Texto} v=${d[k]} mudar=${v => setD(y => ({ ...y, [k]: v }))} ...${x}/><//>`, pin = { type: 'password', inputmode: 'numeric', maxlength: 6 };
  const f = async e => {
    e.preventDefault(); if (d.pin !== d.pin2) return aviso('Os dois PINs não são iguais.', 'erro'); setIndo(true);
    const r = await tentar(() => rpc('pdv_emergencia', { p_aparelho: E.aparelho.token, p_usuario: u.id, p_codigo: d.codigo, p_pin: d.pin }), 'PIN trocado'); setIndo(false);
    if (r?.emergencia) { mudar({ emergencia: r.emergencia }); voltar(); }
  };
  return html`<${Cena} classe="boas"><${Marca}/><form class="cartao" onSubmit=${f}><h1>Esqueci o PIN</h1><p>Use o código de emergência de ${u.nome}, guardado quando a loja foi criada. Outro Admin também pode trocar o PIN em Ajustes, Pessoas.</p>${c('codigo', 'Código de emergência', { autocapitalize: 'characters' })}<div class="dupla">${c('pin', 'PIN novo de 6 números', pin)}${c('pin2', 'Repita o PIN novo', pin)}</div><button class="botao principal grande largo" disabled=${indo}>${indo ? 'Trocando…' : 'Trocar o PIN'}</button><button type="button" class="link" data-voltar onClick=${voltar}>Voltar</button></form><//>`;
}
