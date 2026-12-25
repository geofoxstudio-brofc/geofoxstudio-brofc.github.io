// Tudo que vem antes de abrir o sistema: conectar o aparelho, escolher a pessoa e digitar o PIN.
import { html, useState, useEffect, E, mudar, aviso, tentar, plural, local, nativo } from '../base.js';
import { Icone, Logo, Pessoa, Pin, Campo, Texto, Botao, Leitor } from '../ui.js';
import { entrar, registrarAparelho, situacao, sincronizar, atualizarPerfis, desconectar, errosPin, SemRede } from '../sessao.js';
import { rpc, loja, definirServidor, servidor } from '../nuvem.js';
import { modo, guardarModo, guardar } from '../banco.js';

const nomeAparelho = () => (/iPhone/.test(navigator.userAgent) ? 'iPhone' : /iPad/.test(navigator.userAgent) ? 'iPad' : /Android/.test(navigator.userAgent) ? 'Celular Android' : 'Computador');
export function trocarModo(m) { guardarModo(m); location.hash = ''; location.reload(); }
const Marca = ({ t = 88 }) => html`<div class="marca"><${Logo} t=${t}/><span>Sistema-Disk</span></div>`;
const Cena = ({ children, classe = '' }) => html`<main class=${'entrada ' + classe}>${children}</main>`;

export function BoasVindas() {
  const [passo, setPasso] = useState(null), [lendo, setLendo] = useState(false), [d, setD] = useState({ link: '', url: '', chave: '', codigo: '', loja: '', nome: '', pin: '', pin2: '', aparelho: nomeAparelho() }), [achados, setAchados] = useState([]), [falha, setFalha] = useState(''), [indo, setIndo] = useState(false), [parou, setParou] = useState(null), m = (k, v) => setD(x => ({ ...x, [k]: v }));
  const p = passo || { instalar: 'instalar', conectar: 'conectar', procurar: 'procurando' }[E.fase] || 'inicio', noPc = !!nativo?.loja;
  useEffect(() => { if (E.linkParado) { setParou(E.linkParado); setPasso('ligar'); mudar({ linkParado: null }); } else if (E.fase === 'procurar') buscar(); }, [E.fase]);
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
  /** Usa o QR Code. Se ele estiver certo mas o PC não responder, guarda para tentar de novo sem escanear outra vez. */
  const usar = async t => { setIndo(true); setParou(null); try { await conectarCom(t); } catch (e) { if (local && e instanceof SemRede) setParou(t); else aviso(e.message, 'erro'); } setIndo(false); };
  const escanear = () => { setPasso('ligar'); setLendo(true); };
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
    nada: html`<div class="cartao"><h1>Não achei o PC da loja</h1><ol class="passos"><li>No PC da loja, instale e abra o Sistema-Disk. A loja é criada lá.</li><li>Ligue este celular no mesmo Wi-Fi do PC e procure de novo.</li><li>Ainda não achou? No PC, abra Conectar dispositivos e escaneie o QR Code.</li></ol><${Botao} tipo="principal grande largo" onClick=${buscar}>Procurar de novo<//><${Botao} tipo="grande largo" n="camera" onClick=${escanear}>Escanear QR Code<//>${demo}</div>`,
    restaurar: html`<form class="cartao" onSubmit=${fazer(restaurar)}><h1>Trazer a loja de uma cópia</h1><p>Volta tudo: produtos, vendas, fiado, pessoas e os celulares já conectados. Não use mais o PC antigo depois disso.</p><${Campo} rotulo="Arquivo da cópia (termina em .sistemadisk ou .tampinha)"><input type="file" onChange=${async e => m('copia', (await e.target.files[0]?.text()) || '')}/><//>${c('pin', 'PIN do Admin', pin)}<button class="botao principal grande largo" disabled=${indo || !d.copia}>${indo ? 'Trazendo…' : 'Trazer a loja'}</button>${link('Voltar', () => setPasso('instalar'), { 'data-voltar': true })}</form>`,
    ligar: html`<form class="cartao" onSubmit=${e => { e.preventDefault(); usar(d.link); }}><h1>${parou ? 'Não cheguei no PC da loja' : 'Conectar com o QR Code'}</h1>${parou ? html`<p>Li o QR Code, mas o PC não respondeu.</p><ol class="passos"><li>Ligue este celular no mesmo Wi-Fi do PC. A rede de visitantes não serve.</li><li>No PC, deixe o Sistema-Disk aberto. Se em Conectar dispositivos aparecer Liberar agora, clique.</li></ol><${Botao} tipo="principal grande largo" disabled=${indo} onClick=${() => usar(parou)}>Tentar de novo<//>` : html`<p>${local ? 'No PC da loja' : 'No aparelho que já funciona'}, o Admin abre Conectar dispositivos, no menu.</p>`}
      <${Botao} tipo=${(parou ? '' : 'principal ') + 'grande largo'} n="camera" disabled=${indo} onClick=${() => setLendo(true)}>${indo && !d.link ? 'Conectando…' : 'Escanear QR Code'}<//>${c('link', 'Ou cole aqui o link copiado')}${d.link && html`<button class="botao grande largo" disabled=${indo}>${indo ? 'Conectando…' : 'Conectar'}</button>`}<button type="button" class="link" data-voltar onClick=${() => { setParou(null); setPasso(!local ? 'inicio' : achados.length ? 'conectar' : 'nada'); }}>Voltar</button>${lendo && html`<${Leitor} qr aoFechar=${() => setLendo(false)} aoLer=${t => { setLendo(false); usar(t); }}/>`}</form>`,
    servidor: html`<form class="cartao" onSubmit=${fazer(servidorOk)}><h1>Ligar ao banco de dados</h1><p>Estes dois dados estão no Supabase, no botão Connect do projeto. Se a loja já existe, cole no primeiro campo o link do Admin.</p>${c('url', 'Endereço do projeto (Project URL)', { placeholder: 'https://abc123.supabase.co', inputmode: 'url' })}${c('chave', 'Chave pública (publishable ou anon)')}<button class="botao principal grande largo" disabled=${indo}>${indo ? 'Conferindo…' : 'Continuar'}</button><button type="button" class="link" data-voltar onClick=${() => setPasso('inicio')}>Voltar</button></form>`,
    instalar: html`<form class="cartao" onSubmit=${fazer(instalar)}><h1>Criar a loja</h1>${!window.PDV.codigo && c('codigo', 'Código de instalação', { dica: 'Apareceu no Supabase depois de rodar o arquivo SQL.', autocapitalize: 'characters' })}${c('loja', 'Nome da loja')}${c('nome', 'Seu nome (Admin)')}<div class="dupla">${c('pin', 'PIN de 6 números', pin)}${c('pin2', 'Repita o PIN', pin)}</div>${!noPc && c('aparelho', 'Nome deste aparelho', { dica: 'Ex.: PC do balcão' })}<button class="botao principal grande largo" disabled=${indo}>${indo ? 'Criando…' : 'Criar loja'}</button>${noPc && link('A loja já existe em outro PC', buscar)}${noPc && link('Trazer a loja de uma cópia de segurança', () => setPasso('restaurar'))}${demo}</form>`,
    conectar: html`<form class="cartao" onSubmit=${fazer(conectarPin)}><h1>Primeira vez neste aparelho</h1><p>${achados[0] ? `Achei a loja ${achados[0].nome} neste Wi-Fi. ` : ''}O Admin digita o PIN dele uma vez. Depois, cada um entra tocando no próprio nome.</p>${c('pin', 'PIN do Admin', pin)}${c('aparelho', 'Nome deste aparelho', { dica: 'Ex.: PC do balcão' })}<button class="botao principal grande largo" disabled=${indo}>${indo ? 'Entrando…' : 'Continuar'}</button>${!E.servidorAqui && link(!local ? 'Usar um código' : noPc ? 'Conectar com o link do PC da loja' : 'Escanear QR Code', local ? (noPc ? () => setPasso('ligar') : escanear) : () => setPasso('codigo'))}${noPc && !E.servidorAqui && link('Criar outra loja neste PC', criarAqui)}${demo}</form>`,
    codigo: html`<form class="cartao" onSubmit=${fazer(conectar)}><h1>Conectar este aparelho</h1><p>Peça ao Admin: ele aparece em Conectar dispositivos, no menu.</p>${c('codigo', 'Código de 8 letras e números', { autocapitalize: 'characters' })}${c('aparelho', 'Nome deste aparelho')}<button class="botao principal grande largo" disabled=${indo}>${indo ? 'Conectando…' : 'Conectar'}</button><button type="button" class="link" data-voltar onClick=${() => setPasso(null)}>Voltar</button></form>`,
  }[p]}<//>`;
}
const apontar = d => loja.apontar({ ips: d.i, porta: d.p, digital: d.d });
/** Conecta com o que está no QR Code (ou no link copiado): #conectar=... */
async function conectarCom(texto) {
  const x = (texto || '').match(/#conectar=([\w-]+)/)?.[1]; let d;
  try { d = JSON.parse(atob(x.replace(/-/g, '+').replace(/_/g, '/'))); } catch { throw new Error('Este não é o QR Code do Sistema-Disk.'); }
  if (modo() === 'demo') throw new Error('Na demonstração o QR Code não conecta. Saia dela na tela do PIN e escaneie de novo.');
  if (local ? !d.d : !d.u) throw new Error('Este QR Code é de outra versão do Sistema-Disk.');
  if (E.aparelho) return voltarAoPc(d);
  if (local) { E.servidorAqui = false; await apontar(d); } else definirServidor({ url: d.u, chave: d.k });
  await registrarAparelho(await rpc('pdv_conectar', { p_codigo: d.c, p_aparelho: nomeAparelho() })); aviso('Aparelho conectado');
}
/** Aparelho que já é da loja e perdeu o PC de vista: o QR Code só ensina o endereço novo, nada do que está aqui muda. */
async function voltarAoPc(d) {
  if (!local || E.servidorAqui) return aviso('Este aparelho já está conectado.', 'alerta');
  if ((await loja.endereco())?.digital !== d.d) throw new Error('Este QR Code é de outra loja.');
  await apontar(d); await rpc('pdv_situacao'); mudar({ online: true }); aviso('Achei o PC da loja'); await (E.sessao ? sincronizar() : atualizarPerfis());
}
/** Aberto pelo link do QR Code. */
export async function conectarPorLink() {
  const texto = location.hash; if (!/^#conectar=[\w-]/.test(texto)) return;
  history.replaceState(null, '', location.pathname);
  try { await conectarCom(texto); } catch (e) { const parado = local && e instanceof SemRede && !E.aparelho; if (parado) mudar({ linkParado: texto }); if (!E.aparelho && modo() !== 'demo') mudar({ fase: local ? 'procurar' : 'conectar' }); if (!parado) aviso(e.message, 'erro'); }
}
/** No celular já conectado que está sem o PC: escanear o QR Code resolve quando o Wi-Fi não deixa achar sozinho. */
export function AcharPc() {
  const [lendo, setLendo] = useState(false), [indo, setIndo] = useState(false);
  if (E.online || !local || nativo?.loja || modo() === 'demo') return null;
  return html`<button type="button" class="link" disabled=${indo} onClick=${() => setLendo(true)}>${indo ? 'Procurando o PC…' : 'Escanear o QR Code do PC da loja'}</button>${lendo && html`<${Leitor} qr aoFechar=${() => setLendo(false)} aoLer=${async t => { setLendo(false); setIndo(true); await tentar(() => conectarCom(t)); setIndo(false); }}/>`}`;
}

export function Perfis() {
  const [u, setU] = useState(null), [esp, setEsp] = useState(false), [erro, setErro] = useState(''), [esq, setEsq] = useState(false), l = E.usuarios.filter(x => x.ativo !== false), [agora, setAgora] = useState(new Date());
  useEffect(() => { const t = setInterval(() => setAgora(new Date()), 10000); return () => clearInterval(t); }, []);
  const pes = l.find(x => x.id === u) || (l.length === 1 ? l[0] : null);
  const ok = async (pin, quem = pes) => { setEsp(true); setErro(''); try { await entrar(quem.id, pin); mudar({ motivoBloqueio: null }); } catch (e) { if (e.pedePin) setU(quem.id); setErro(e.message); navigator.vibrate?.(200); } setEsp(false); };
  const escolher = x => { if (esp) return; if (x.sem_pin && x.papel !== 'admin') ok('', x); else { setErro(''); setU(x.id); } };
  if (E.emergencia) return html`<${Cena} classe="boas"><${Marca}/><div class="cartao"><h1>Guarde este código</h1><p>Ele só serve se um dia você esquecer o PIN do Admin. Tire uma foto ou anote fora do balcão.</p><p class="codigo">${E.emergencia.slice(0, 4)} ${E.emergencia.slice(4)}</p><${Botao} tipo="principal grande largo" onClick=${() => mudar({ emergencia: null })}>Já guardei<//></div><//>`;
  if (esq && pes) return html`<${Esqueci} u=${pes} voltar=${() => setEsq(false)}/>`;
  if (E.removido) return html`<${Cena} classe="boas"><${Marca}/><div class="cartao"><h1>Aparelho desconectado</h1><p>Um Admin desconectou este aparelho. Para usar de novo, peça um código novo.</p>${E.fila.length > 0 && html`<p class="nota alerta">Há ${plural(E.fila.length, 'registro', 'registros')} neste aparelho que não chegaram ${local ? 'ao PC da loja' : 'à nuvem'}. Fale com o Admin antes de continuar.</p>`}<${Botao} tipo="principal largo" onClick=${() => desconectar()}>Limpar e conectar de novo<//></div><//>`;
  return html`<${Cena}><div class=${"fachada" + (pes ? " curta" : "")}>${!pes && html`<${Logo} t="88"/>`}<h1>${E.loja?.nome || 'Sistema-Disk'}</h1><p>${agora.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
      ${E.fila.length > 0 && html`<p class="pendente"><${Icone} n="semnuvem" t="18"/>${plural(E.fila.length, 'registro guardado', 'registros guardados')} aqui, esperando ${local ? 'o PC da loja' : 'a internet'}</p>`}${!E.online && html`<p class="pendente"><${Icone} n="semnuvem" t="18"/>${!local ? 'Sem internet' : E.servidorAqui ? 'O banco deste PC está abrindo' : 'Sem conexão com o PC da loja'}. Dá para entrar e vender normalmente.</p>`}<${AcharPc}/></div>
    <div class="balcao">${E.motivoBloqueio && html`<p class="nota">${E.motivoBloqueio}</p>`}${pes ? html`<div class="digitar"><${Pessoa} u=${pes} t="104"/><h2>${pes.nome}</h2><p class=${erro ? 'erro' : ''} role="status">${erro || 'Digite seu PIN'}</p><${Pin} key=${pes.id} aoEnviar=${ok} esperando=${esp}/>${pes.papel === 'admin' && modo() !== 'demo' && html`<button type="button" class="link" onClick=${() => setEsq(true)}>Esqueci o PIN</button>`}${l.length > 1 && html`<button type="button" class="link" data-voltar onClick=${() => { setU(null); setErro(''); }}>Não sou ${pes.nome.split(' ')[0]}</button>`}</div>`
      : html`<h2>Quem vai usar?</h2>${erro && html`<p class="erro" role="status">${erro}</p>`}<div class="pessoas grandes">${l.map(x => html`<button type="button" key=${x.id} onClick=${() => escolher(x)}><${Pessoa} u=${x} t="112"/>${x.nome}</button>`)}</div>`}
      ${modo() === 'demo' && html`<p class="nota centro">Demonstração. PIN da Ana (Admin): 246810.${l.some(x => x.nome === 'Bruno' && x.sem_pin) ? ' O Bruno (vendedor) entra sem PIN.' : ''}<br/><button type="button" class="link" onClick=${() => trocarModo(null)}>Sair da demonstração</button></p>`}</div><//>`;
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
