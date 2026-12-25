// Conversa com o banco online (Supabase) e avisos em tempo real.
import { E } from './base.js';
import { modo } from './banco.js';

export class SemRede extends Error { constructor() { super('Sem internet agora. Tente de novo quando a conexão voltar.'); } }
export class Recusado extends Error { constructor(m, codigo) { super(m); this.codigo = codigo; } }

let base = { url: '', chave: '' };
export const servidor = () => base;
export function definirServidor(s) { base = { url: (s?.url || '').trim().replace(/\/+$/, ''), chave: (s?.chave || '').trim() }; }

export async function rpc(fn, corpo = {}, limite = 15000) {
  if (!navigator.onLine) throw new SemRede();
  if (modo() === 'demo') return (await import('./demo.js')).rpc(fn, corpo);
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
export const aoVivo = () => ws?.readyState === 1 || modo() === 'demo';
export function ouvir(canal, f) {
  aoMudar = f;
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
export function pararDeOuvir() { clearTimeout(nova); clearInterval(batida); ws?.close(); ws = null; }
