// Conversa com o servidor da loja (o PC da loja, ou o Supabase no navegador) e avisos em tempo real.
import { E, local, nativo } from './base.js';
import { modo } from './banco.js';

export class SemRede extends Error { constructor() { super(!local ? 'Sem internet agora. Tente de novo quando a conexão voltar.' : E.servidorAqui ? 'O banco deste PC está abrindo. Tente de novo em instantes.' : 'Sem conexão com o PC da loja. Veja se ele está ligado e se este aparelho está no Wi-Fi da loja.'); } }
export class Recusado extends Error { constructor(m, codigo) { super(m); this.codigo = codigo; } }

// Celular: a página pede, o Android responde depois pelo número do pedido. No PC, quem responde é o próprio programa.
const pedidos = new Map(); let np = Date.now() % 1e9;
window.tampinhaResposta = id => { const t = nativo.resposta(id); pedidos.get(id)?.(t); pedidos.delete(id); };
const pede = (m, ...a) => new Promise(ok => { const id = ++np; pedidos.set(id, ok); nativo[m](id, ...a); });
export const loja = !local || !nativo ? null : nativo.loja || {
  estado: async () => ({ papel: 'cliente' }), procurar: async () => JSON.parse(await pede('procurar')), apontar: async d => nativo.apontar(JSON.stringify(d)), endereco: async () => JSON.parse(nativo.destino()),
  pedir: async (fn, corpo, limite) => { const t = await pede('pedir', fn, JSON.stringify(corpo), limite), i = t.indexOf('\n'); return { status: +t.slice(0, i), texto: t.slice(i + 1) }; },
};

let base = { url: '', chave: '' };
export const servidor = () => base;
export function definirServidor(s) { base = { url: (s?.url || '').trim().replace(/\/+$/, ''), chave: (s?.chave || '').trim() }; }

export async function rpc(fn, corpo = {}, limite = 15000) {
  if (!local && !navigator.onLine) throw new SemRede();
  if (modo() === 'demo') return (await import('./demo.js')).rpc(fn, corpo);
  if (loja) {
    const x = await Promise.race([loja.pedir(fn, corpo, limite), new Promise(ok => setTimeout(ok, limite + 4000, { status: 0 }))]).catch(() => ({ status: 0 }));
    if (!x.status || x.status === 503) throw new SemRede();
    let j; try { j = JSON.parse(x.texto); } catch { throw new SemRede(); }
    if (x.status === 200) return j;
    throw new Recusado(j?.code?.startsWith?.('PDV') ? j.message : 'O servidor não conseguiu concluir: ' + (j?.message || x.status), j?.code);
  }
  let r;
  try {
    r = await fetch(`${base.url}/rest/v1/rpc/${fn}`, {
      method: 'POST', headers: { apikey: base.chave, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(limite), cache: 'no-store',
    });
  } catch { throw new SemRede(); }
  if (r.status >= 502 && r.status <= 504 || r.status === 429 || r.status === 540) throw new SemRede();
  const j = await r.json().catch(() => null);
  if (r.ok) return j;
  if (j?.code?.startsWith?.('PDV')) throw new Recusado(j.message, j.code);
  if (j?.code === 'PGRST202') throw new Recusado('O banco está desatualizado. Rode de novo o arquivo instalar.sql no Supabase.', 'SQL');
  if (r.status === 401 || r.status === 403) throw new Recusado('A chave do Supabase não foi aceita. Confira o endereço e a chave.', 'CHAVE');
  throw new Recusado('O servidor não conseguiu concluir: ' + (j?.message || r.status), j?.code);
}

// Protocolo do Supabase Realtime. Só recebe "mudou"; os dados vêm pela sincronização.
let ws, batida, nova, ref = 0, aoMudar = () => {};
// No PC da loja é mais simples: o aparelho pergunta "mudou?" e a resposta vem quando mudar.
let turno = 0, canalAtual = null, vivo = false;
export const aoVivo = () => vivo || ws?.readyState === 1 || modo() === 'demo';
export function ouvir(canal, f) {
  aoMudar = f;
  if (local && modo() !== 'demo') { if (canal && canal !== canalAtual) acompanhar(canal); return; }
  clearTimeout(nova);
  if (modo() === 'demo' || !canal || !navigator.onLine || (ws && ws.readyState < 2)) return;
  ws = new WebSocket(`${base.url.replace(/^http/, 'ws')}/realtime/v1/websocket?apikey=${encodeURIComponent(base.chave)}&vsn=1.0.0`);
  const manda = (topic, event, payload = {}) => ws.readyState === 1 && ws.send(JSON.stringify({ topic, event, payload, ref: String(++ref) }));
  ws.onopen = () => {
    manda('realtime:' + canal, 'phx_join', { config: { broadcast: { self: false, ack: false }, presence: { key: '' }, postgres_changes: [], private: false } });
    clearInterval(batida);
    batida = setInterval(() => manda('phoenix', 'heartbeat'), 25000);
  };
  ws.onmessage = m => { try { const j = JSON.parse(m.data); if (j.event === 'broadcast' && j.payload?.event === 'mudou') aoMudar(); } catch {} };
  ws.onclose = () => { clearInterval(batida); clearTimeout(nova); if (E.fase === 'aberto') nova = setTimeout(() => ouvir(canal, f), 8000); };
}
async function acompanhar(canal) {
  const eu = ++turno; canalAtual = canal;
  for (let v = 0, falhou = false; turno === eu;) {
    try { const r = await rpc('mudou', { canal, v }, 32000); if (turno !== eu) return; vivo = true; if (falhou || v && r.v !== v) aoMudar(); v = r.v; falhou = false; }
    catch (e) { if (turno !== eu) return; vivo = false; falhou = true; if (e instanceof Recusado) { canalAtual = null; return aoMudar(); } await new Promise(ok => setTimeout(ok, 4000)); }
  }
}
export function pararDeOuvir() { turno++; canalAtual = null; vivo = false; clearTimeout(nova); clearInterval(batida); ws?.close(); ws = null; }
