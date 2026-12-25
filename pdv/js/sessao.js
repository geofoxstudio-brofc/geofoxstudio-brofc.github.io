// Aparelho, entrada por PIN, fila offline e sincronização.
import { E, mudar, aviso, uuid, admin, cfg, r2, local } from './base.js';
import { kv, guardar, todos, transacao, modo } from './banco.js';
import { rpc, loja, ouvir, pararDeOuvir, definirServidor, servidor, SemRede, Recusado, aoVivo } from './nuvem.js';

// ---------- criptografia do navegador
const enc = new TextEncoder();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
export async function assinar(texto, token) {
  const k = await crypto.subtle.importKey('raw', enc.encode(token), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(texto)));
}
async function chaveDoPin(pin, sal) {
  const k = await crypto.subtle.importKey('raw', enc.encode(pin || 'sem PIN'), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: 310000 }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
// O "cofre" guarda a sessão de cada pessoa trancada pelo PIN dela: é o que permite entrar sem internet.
async function trancar(usuario, pin, sessao) {
  const sal = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const dados = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await chaveDoPin(pin, sal), enc.encode(JSON.stringify(sessao)));
  await guardar('cofres', { ...(await kv('cofres')), [usuario]: { sal, iv, dados } });
}
async function destrancar(usuario, pin) {
  const c = (await kv('cofres'))?.[usuario];
  if (!c) return null;
  try { return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: c.iv }, await chaveDoPin(pin, c.sal), c.dados))); } catch { return false; }
}

// ---------- início
export async function iniciar() {
  definirServidor((await kv('servidor')) || window.PDV);
  if (loja) E.servidorAqui = (await loja.estado()).papel === 'servidor';
  const [aparelho, perfis, fila, seq, caixaId, enviados] = await Promise.all([kv('aparelho'), kv('perfis'), todos('fila'), kv('seq'), kv('caixa'), kv('enviados')]);
  const fotos = new Map();
  mudar({ aparelho, fila, enviados: enviados || [], seq: seq || 0, caixaId, fotos, loja: perfis?.loja, usuarios: perfis?.usuarios || [] });
  await lerFotos();
  if (!aparelho && loja && modo() !== 'demo') return mudar({ fase: 'procurar' });
  if (!aparelho) return mudar({ fase: modo() === 'demo' || servidor().url ? await situacao() : 'boasvindas' });
  mudar({ fase: 'perfis' });
  atualizarPerfis();
}
export async function situacao() {
  try { return (await rpc('pdv_situacao')).instalada ? 'conectar' : 'instalar'; } catch (e) { if (!(e instanceof SemRede)) aviso(e.message, 'erro'); return servidor().url ? 'conectar' : 'boasvindas'; }
}
export async function registrarAparelho(a) {
  const aparelho = { token: a.token, id: a.id, numero: a.numero, nome: a.nome };
  await guardar('aparelho', aparelho);
  if (modo() !== 'demo') await guardar('servidor', servidor());
  navigator.storage?.persist?.();
  mudar({ aparelho, emergencia: a.emergencia });
  await atualizarPerfis();
  mudar({ fase: 'perfis' });
}
export async function atualizarPerfis() {
  try {
    const p = await rpc('pdv_perfis', { p_aparelho: E.aparelho.token });
    if (p.erro === 'removido') { mudar({ removido: true }); return; }
    p.usuarios ||= [];
    const aparelho = { ...E.aparelho, ...p.aparelho };
    await guardar('aparelho', aparelho);
    await guardar('perfis', p);
    mudar({ loja: p.loja, usuarios: p.usuarios, aparelho, removido: false });
    await buscarFotos(p.usuarios.map(u => u.foto_id));
    enviarFila().catch(() => {});
  } catch { /* sem internet: usa os perfis já guardados */ }
}

// ---------- entrada por PIN
let errosLocais = 0, travadoAte = 0;
/** Mensagem para PIN errado ou espera, igual ao entrar e ao conectar um aparelho novo. */
export const errosPin = r => (r.erro === 'espera' ? `Muitas tentativas. Espere ${r.segundos > 90 ? Math.ceil(r.segundos / 60) + ' minutos' : r.segundos + ' segundos'}.` : r.restam > 0 ? `PIN incorreto. Restam ${r.restam} tentativas.` : 'PIN incorreto. Entrada travada por 1 minuto.');
async function obterSessao(usuario, pin) {
  if (Date.now() < travadoAte) throw new Error(`Muitas tentativas. Espere ${Math.ceil((travadoAte - Date.now()) / 1000)} segundos.`);
  try {
    const r = await rpc('pdv_entrar', { p_aparelho: E.aparelho.token, p_usuario: usuario, p_pin: pin }, 8000);
    if (r.erro === 'pin' || r.erro === 'espera') throw new Error(errosPin(r));
    if (r.erro === 'digite') { atualizarPerfis(); throw Object.assign(new Error('Agora é preciso digitar o PIN.'), { pedePin: true }); }
    if (r.erro === 'removido') { mudar({ removido: true }); throw new Error('Este aparelho foi desconectado pelo Admin.'); }
    if (r.erro) throw new Error('Este usuário não está mais ativo.');
    await trancar(usuario, r.usuario.sem_pin ? '' : pin, r);
    errosLocais = 0;
    return r;
  } catch (e) {
    if (!(e instanceof SemRede)) throw e;
    const s = await destrancar(usuario, pin);
    if (s === null) throw new Error((local ? new SemRede().message : 'Sem internet.') + ' Na primeira vez de cada pessoa é preciso ter conexão.');
    if (s === false && !pin) throw Object.assign(new Error('Sem conexão agora. Só desta vez, use o PIN antigo.'), { pedePin: true });
    if (s === false) {
      if (++errosLocais >= 5) { travadoAte = Date.now() + 60000; errosLocais = 0; }
      throw new Error('PIN incorreto.');
    }
    errosLocais = 0;
    return s;
  }
}
/** A loja voltou de uma cópia mais antiga que o acesso desta pessoa: as vendas dela que ficaram paradas aqui valem com o acesso novo. */
async function reassinar(s) {
  for (const f of E.fila) if (f.erro === 'Assinatura inválida.' && f.op.usuario === s.usuario.id && f.sessao !== s.sessao) {
    f.assinatura = await assinar(f.corpo, s.token); f.sessao = s.sessao; delete f.erro; await transacao(['fila'], l => l.put(f));
  }
}
export async function entrar(usuario, pin) {
  const s = await obterSessao(usuario, pin);
  await reassinar(s);
  await carregarLocal(s.usuario);
  mudar({ sessao: { token: s.token, id: s.sessao }, eu: s.usuario, fase: 'aberto', custos: {} });
  tocar();
  sincronizar().then(() => !local && E.online && E.sessao && rpc('pdv_backup_do_dia', { p_token: E.sessao.token }, 90000)).catch(() => {});
}
/** PIN do Admin para liberar uma única operação, mesmo sem internet. */
export async function autorizar(op, usuario, pin) {
  const s = await obterSessao(usuario, pin);
  if (s.usuario.papel !== 'admin') throw new Error('Este usuário não é Admin.');
  if (E.eu?.id === usuario) mudar({ sessao: { token: s.token, id: s.sessao } });
  return { sessao: s.sessao, assinatura: await assinar('autorizo:' + op, s.token) };
}
export function bloquear(motivo) {
  if (E.fase !== 'aberto') return;
  E.dialogos.forEach(d => d.responder(null));
  pararDeOuvir();
  mudar({ fase: 'perfis', eu: null, sessao: null, custos: {}, carrinho: null, dialogos: [], motivoBloqueio: motivo });
  atualizarPerfis();
}

// ---------- bloqueio após tempo parado
let ultimo = Date.now();
export const tocar = () => { ultimo = Date.now(); };
for (const ev of ['pointerdown', 'keydown', 'wheel']) addEventListener(ev, tocar, { passive: true, capture: true });
const conferirParado = () => { if (E.fase === 'aberto' && Date.now() - ultimo > cfg('bloqueio_min', 5) * 60000) bloquear('Bloqueado por ficar parado. Seu trabalho está guardado.'); };
setInterval(conferirParado, 3000);

// ---------- dados guardados no aparelho
async function carregarLocal(eu) {
  const [produtos, clientes, categorias, extra, carrinho] = await Promise.all([todos('produtos'), todos('clientes'), todos('categorias'), kv('extra'), kv('carrinho:' + eu.id)]);
  mudar({
    produtos: new Map(produtos.map(p => [p.id, p])), clientes: new Map(clientes.map(c => [c.id, c])), categorias: ordenar(categorias),
    caixas: extra?.caixas || [], pedidos: extra?.pedidos || [], carrinho: carrinho || null,
  });
  recalcular();
}
const ordenar = l => l.filter(c => c.ativo).sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome));
async function lerFotos() {
  const b = await import('./banco.js').then(m => m.abrir());
  await new Promise(ok => { const c = b.transaction('fotos').objectStore('fotos').openCursor(); c.onsuccess = () => { const r = c.result; if (r) { E.fotos.set(r.key, r.value); r.continue(); } else ok(); }; c.onerror = ok; });
}
export async function buscarFotos(ids) {
  const faltam = [...new Set(ids)].filter(i => i && !E.fotos.has(i));
  for (let i = 0; i < faltam.length; i += 40) {
    const f = await rpc('pdv_fotos', { p_aparelho: E.aparelho.token, p_ids: faltam.slice(i, i + 40) }, 30000);
    await transacao(['fotos'], s => Object.entries(f).forEach(([k, v]) => { s.put(v, k); E.fotos.set(k, v); }));
    mudar({});
  }
}

// ---------- efeito do que ainda não foi enviado (estoque, fiado, caixa)
/** O que o servidor já aceitou, mas ainda não voltou nos números oficiais, continua contando na tela. */
const efeitos = () => [...E.enviados, ...E.fila];
/** Quanto a venda tira de cada produto que guarda estoque. */
export function consumo(itens) {
  const m = new Map();
  for (const i of itens) {
    const p = E.produtos.get(i.produto_id);
    const b = p?.base_id ? E.produtos.get(p.base_id) : p;
    if (b?.controla) m.set(b.id, (m.get(b.id) || 0) + i.qtd * (p.base_id ? Number(p.consumo) : 1));
  }
  return m;
}
function recalcular() {
  const est = new Map(), cli = new Map(), novos = new Map();
  for (const f of efeitos()) {
    const { tipo, dados: d } = f.op;
    if (tipo === 'venda') {
      consumo(d.itens).forEach((q, id) => est.set(id, (est.get(id) || 0) - q));
      const fi = d.pagamentos.filter(p => p.forma === 'fiado').reduce((s, p) => s + p.valor, 0);
      if (fi) cli.set(d.cliente_id, (cli.get(d.cliente_id) || 0) + fi);
    } else if (tipo === 'fiado_receber') cli.set(d.cliente_id, (cli.get(d.cliente_id) || 0) - d.valor);
    else if (tipo === 'cliente_salvar') novos.set(d.id, d);
  }
  mudar({ deltaEstoque: est, deltaSaldo: cli, clientesFila: novos });
}
export function estoqueDe(p) {
  const b = p?.base_id ? E.produtos.get(p.base_id) : p;
  if (!b?.controla) return null;
  const s = Number(b.estoque) + (E.deltaEstoque?.get(b.id) || 0);
  return p.base_id ? Math.floor(s / Number(p.consumo) + 1e-6) : s;
}
export const listaClientes = () => {
  const l = [...E.clientes.values()].map(c => ({ ...c, ...(E.clientesFila?.get(c.id) || {}), limite: c.limite }));
  E.clientesFila?.forEach((c, id) => { if (!E.clientes.has(id)) l.push({ limite: cfg('limite_fiado', 0), saldo: 0, ativo: true, ...c }); });
  return l.filter(c => c.ativo !== false).map(c => ({ ...c, saldo: r2(Number(c.saldo || 0) + (E.deltaSaldo?.get(c.id) || 0)) })).sort((a, b) => a.nome.localeCompare(b.nome));
};
export function listaPedidos() {
  const m = new Map(E.pedidos.map(p => [p.id, p]));
  for (const { op: { tipo, dados: d, quando, usuario } } of efeitos()) {
    if (tipo === 'pedido_salvar') m.set(d.id, { ...d, quando, usuario_id: usuario });
    else if (tipo === 'pedido_descartar' || tipo === 'venda') m.delete(d.id);
  }
  return [...m.values()];
}
export const cliente = id => (id ? listaClientes().find(c => c.id === id) : null);

/** Caixa em uso neste aparelho, somando o que ainda está na fila. */
export function caixaAtual() {
  if (!E.caixaId) return null;
  const naFila = efeitos().map(f => f.op).filter(o => o.dados.caixa_id === E.caixaId || o.dados.id === E.caixaId);
  const abre = naFila.find(o => o.tipo === 'caixa_abrir');
  const c = E.caixas.find(x => x.id === E.caixaId) || (abre && {
    id: E.caixaId, numero: null, aparelho: E.aparelho.nome, aparelho_id: E.aparelho.id, aberto_por: abre.usuario, aberto_em: abre.quando, saldo_inicial: abre.dados.saldo_inicial,
    saldo: { formas: { dinheiro: abre.dados.saldo_inicial, pix: 0, debito: 0, credito: 0 }, fiado: 0, vendas: 0, qtd: 0, sangrias: 0, suprimentos: 0, recebimentos: 0, devolucoes: 0, saldo_inicial: abre.dados.saldo_inicial },
  });
  if (!c) return null;
  const s = structuredClone(c.saldo);
  for (const { tipo, dados: d } of naFila) {
    if (tipo === 'venda') {
      s.vendas += d.total; s.qtd++;
      for (const p of d.pagamentos) p.forma in s.formas ? (s.formas[p.forma] += p.valor) : p.forma === 'fiado' && (s.fiado += p.valor);
      s.formas.dinheiro -= d.troco || 0;
    } else if (tipo === 'caixa_mov') { const e = d.tipo === 'suprimento' ? 1 : -1; s.formas.dinheiro += e * d.valor; s[d.tipo === 'suprimento' ? 'suprimentos' : 'sangrias'] += d.valor; }
    else if (tipo === 'fiado_receber') { s.formas[d.forma] += d.valor; s.recebimentos += d.valor; }
  }
  for (const k in s.formas) s.formas[k] = r2(s.formas[k]);
  return { ...c, saldo: s };
}
export const usarCaixa = async id => { await guardar('caixa', id); mudar({ caixaId: id }); };

// ---------- gravações
/** Grava direto no servidor (cadastros e ajustes). Repete com o mesmo número, então nunca duplica. */
export async function gravar(tipo, dados, { op = uuid(), autorizacao = null } = {}) {
  const corpo = { p_token: E.sessao.token, p_op: op, p_tipo: tipo, p_dados: dados, p_autorizacao: autorizacao };
  let r;
  for (let i = 0; ; i++) {
    try { r = await rpc('pdv_gravar', corpo, 20000); break; } catch (e) {
      if (e.codigo === 'PDV01') bloquear(e.message);
      if (!(e instanceof SemRede) || i >= 1 || !navigator.onLine) throw e;
    }
  }
  await sincronizar();
  return r;
}

/** Vendas, caixa e fiado: primeiro no aparelho, depois na nuvem. */
export async function enfileirar(tipo, dados, { op = uuid(), autorizacao = null, junto } = {}) {
  const o = { id: op, tipo, quando: new Date().toISOString(), dados, ...(autorizacao && { autorizacao }) };
  const corpo = JSON.stringify(o);
  const f = { corpo, sessao: E.sessao.id, assinatura: await assinar(corpo, E.sessao.token), op: { ...o, usuario: E.eu.id } };
  await transacao(['fila', 'kv', 'vendas'], (fila, k, vendas) => {
    fila.add(f).onsuccess = e => { f.n = e.target.result; };
    junto?.(k, vendas);
  });
  E.fila = [...E.fila, f];
  recalcular();
  sincronizar();
  return o;
}

let enviando = null;
/** Envia a fila em ordem. Devolve os itens aceitos, que só saem do aparelho depois disso. */
function enviarFila() {
  if (!E.fila.length) return Promise.resolve([]);
  return (enviando ??= (async () => {
    const aceitos = [];
    try {
      const pendentes = [...E.fila];
      for (let i = 0; i < pendentes.length; i += 15) {
        const lote = pendentes.slice(i, i + 15);
        const r = await rpc('pdv_enviar', { p_aparelho: E.aparelho.token, p_ops: lote.map(({ corpo, sessao, assinatura }) => ({ corpo, sessao, assinatura })) }, 30000);
        for (const [j, x] of r.entries()) {
          if (x.ok) { aceitos.push(lote[j]); if (x.aviso) aviso(x.aviso, 'alerta', 9000); } else lote[j].erro = x.erro;
        }
      }
    } finally {
      if (aceitos.length) {
        const ids = new Set(aceitos.map(f => f.n)), enviados = [...E.enviados, ...aceitos.map(({ n, op }) => ({ n, op }))];
        await transacao(['fila', 'vendas', 'kv'], (fila, vendas, k) => {
          k.put(enviados, 'enviados');
          aceitos.forEach(f => {
            fila.delete(f.n);
            if (f.op.tipo === 'venda') { const q = vendas.get(f.op.dados.id); q.onsuccess = () => q.result && vendas.put({ ...q.result, enviada: true }); }
          });
        });
        E.enviados = enviados;
        E.fila = E.fila.filter(f => !ids.has(f.n));
      }
      mudar({});
    }
    return aceitos;
  })().finally(() => { enviando = null; }));
}

let rodando = null, denovo = false;
export function sincronizar() {
  if (rodando) { denovo = true; return rodando; }
  return (rodando = (async () => {
    mudar({ sincronizando: true });
    try {
      do { denovo = false; await umaVez(); } while (denovo && E.sessao);
      mudar({ online: true, falha: null, ultimaSinc: Date.now() });
    } catch (e) {
      if (e instanceof SemRede) mudar({ online: false });
      else if (e.codigo === 'PDV01' && E.sessao) bloquear(e.message);
      else { mudar({ falha: e.message }); console.error(e); }
    } finally { rodando = null; mudar({ sincronizando: false }); }
  })());
}
async function umaVez() {
  if (E.fila.length) await enviarFila();
  if (!E.sessao) return;
  const quem = E.eu.id, versao = (await kv('versao')) || 0, incluidos = new Set(E.enviados.map(f => f.n));
  const r = await rpc('pdv_sincronizar', { p_token: E.sessao.token, p_desde: versao }, 30000);
  if (E.eu?.id !== quem) return;
  const enviados = E.enviados.filter(f => !incluidos.has(f.n));
  await transacao(['kv', 'produtos', 'clientes', 'categorias'], (k, p, c, g) => {
    k.put(enviados, 'enviados');
    if (r.desde === 0) { p.clear(); c.clear(); g.clear(); }
    r.produtos.forEach(x => p.put(x)); r.clientes.forEach(x => c.put(x)); r.categorias.forEach(x => g.put(x));
    k.put(r.versao, 'versao'); k.put({ caixas: r.caixas, pedidos: r.pedidos }, 'extra');
    k.put({ loja: r.loja, usuarios: r.usuarios.filter(u => u.ativo) }, 'perfis');
  });
  const novas = r.categorias.length || r.desde === 0 ? ordenar(await todos('categorias')) : E.categorias;
  // Daqui até o recalcular é tudo de uma vez: a tela nunca mostra um número pela metade.
  E.enviados = E.enviados.filter(f => !incluidos.has(f.n));
  if (r.desde === 0) { E.produtos.clear(); E.clientes.clear(); }
  r.produtos.forEach(x => E.produtos.set(x.id, x)); r.clientes.forEach(x => E.clientes.set(x.id, x));
  const fechado = E.caixaId && !r.caixas.some(c => c.id === E.caixaId) && !efeitos().some(f => f.op.dados.id === E.caixaId);
  mudar({ loja: r.loja, usuarios: r.usuarios, eu: r.eu, categorias: novas, caixas: r.caixas, pedidos: r.pedidos, contas: r.contas, pulso: E.pulso + 1 });
  recalcular();
  if (fechado) { await usarCaixa(null); aviso('O caixa que este aparelho usava foi fechado.', 'alerta'); }
  ouvir(r.loja.canal, () => { clearTimeout(ouvir.t); ouvir.t = setTimeout(sincronizar, 250); });
  if (admin()) rpc('pdv_custos', { p_token: E.sessao.token }).then(custos => mudar({ custos })).catch(() => {});
  buscarFotos([...r.produtos, ...r.usuarios].map(x => x.foto_id)).catch(() => {});
}

// Tenta de novo sozinho: ao voltar a internet, ao abrir a tela e de tempos em tempos.
addEventListener('online', () => { mudar({ online: true }); E.sessao ? sincronizar() : E.aparelho && atualizarPerfis(); });
addEventListener('offline', () => { if (local) return; mudar({ online: false }); pararDeOuvir(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { conferirParado(); if (E.sessao) sincronizar(); } });
setInterval(() => {
  if (!E.aparelho || document.hidden && !E.fila.length) return;
  const passou = Date.now() - (E.ultimaSinc || 0);
  if (E.sessao ? passou > (aoVivo() && E.online ? 60000 : 12000) : E.fila.length) E.sessao ? sincronizar() : enviarFila().catch(() => {});
}, 6000);

export async function desconectar() {
  await transacao(['kv', 'produtos', 'clientes', 'categorias', 'vendas', 'fotos', 'fila'], (...s) => s.forEach(x => x.clear()));
  location.reload();
}
/** Lê do servidor telas que só fazem sentido com internet. */
export async function consultar(fn, args = {}) {
  try { return await rpc(fn, { p_token: E.sessao?.token, ...args }, /relatorio|exportar|backup/.test(fn) ? 90000 : 15000); } catch (e) { if (e.codigo === 'PDV01' && E.sessao) bloquear(e.message); throw e; }
}
export { SemRede, Recusado };
