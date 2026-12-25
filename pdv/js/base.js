// Peças comuns: estado do aplicativo, formatos brasileiros e pequenas ajudas.
export { html, render, useState, useEffect, useLayoutEffect, useRef, useMemo, useErrorBoundary } from '../vendor/preact.js';
import { useState, useLayoutEffect } from '../vendor/preact.js';

/** Aplicativos instalados: o servidor é o PC da loja, no Wi-Fi. No navegador continua sendo o endereço do config.js. */
export const local = !!window.PDV?.local;

// ---------- estado único do aplicativo
const ouvintes = new Set();
export const E = {
  fase: 'carregando', rota: 'inicio', online: local || navigator.onLine, servidorAqui: false, sincronizando: false, pulso: 0,
  pc: matchMedia('(min-width: 900px)').matches, toque: matchMedia('(pointer: coarse)').matches,
  loja: null, aparelho: null, usuarios: [], eu: null, sessao: null,
  produtos: new Map(), clientes: new Map(), categorias: [], caixas: [], pedidos: [], contas: null, custos: {}, fotos: new Map(),
  fila: [], enviados: [], caixaId: null, seq: 0, carrinho: null, avisos: [], dialogos: [],
};
// Avisa na hora: assim tudo que mudou junto é desenhado de uma vez, de fora para dentro. Se o aviso esperasse, uma janela
// que está fechando seria redesenhada depois de a pessoa sair (E.eu vazio), daria erro e a tela ficaria presa.
export function mudar(p) { Object.assign(E, p); ouvintes.forEach(f => f()); }
export function useE() {
  const [, f] = useState(0);
  useLayoutEffect(() => { const g = () => f(n => n + 1); ouvintes.add(g); return () => ouvintes.delete(g); }, []);
  return E;
}
for (const [q, k] of [['(min-width: 900px)', 'pc'], ['(pointer: coarse)', 'toque']]) matchMedia(q).addEventListener('change', e => mudar({ [k]: e.matches }));
export const admin = () => E.eu?.papel === 'admin';
export const cfg = (k, padrao) => E.loja?.config?.[k] ?? padrao;

// ---------- números e textos
const fBRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const fQtd = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 });
const fPct = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
export const r2 = n => Math.round((Number(n) + Number.EPSILON * Math.sign(n)) * 100) / 100;
export const brl = n => fBRL.format(r2(n || 0) || 0);
export const qtd = n => fQtd.format(Math.abs(n) < 0.0005 ? 0 : n || 0);
export const pct = n => fPct.format(n || 0) + '%';
export const soma = (l, f) => r2(l.reduce((s, x) => s + (Number(f(x)) || 0), 0));
export const numero = t => { // aceita "1.234,56", "1234.56" e "R$ 5"
  if (typeof t === 'number') return t;
  let s = String(t ?? '').replace(/[^\d,.-]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
};
export const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const plural = (n, um, mais) => `${qtd(n)} ${n === 1 ? um : mais}`;
export const uuid = () => crypto.randomUUID();
export const espera = ms => new Promise(r => setTimeout(r, ms));

// ---------- datas (no relógio do aparelho)
const d = t => (/^\d{4}-\d\d-\d\d$/.test(t) ? new Date(t + 'T12:00:00') : new Date(t));
export const dia = t => d(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
export const diaCurto = t => d(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
export const semana = t => d(t).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
export const hora = t => d(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
export const quando = t => (iso(d(t)) === iso() ? 'Hoje' : diaCurto(t)) + ' às ' + hora(t);
export const iso = (x = new Date()) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
export const somaDias = (n, x = new Date()) => { const y = new Date(x); y.setDate(y.getDate() + n); return iso(y); };

export const FORMAS = { dinheiro: 'Dinheiro', pix: 'Pix', debito: 'Débito', credito: 'Crédito', fiado: 'Fiado', troca: 'Vale-troca' };
export const CORES = ['#14734A', '#C2311E', '#D97A00', '#1D6FA5', '#7A3E9D', '#B3446C', '#6B4B2A', '#2F7F86', '#4B5A63', '#7D7F00'];

// ---------- avisos rápidos e perguntas
let nAviso = 0;
export function aviso(texto, tipo = 'ok', ms = tipo === 'erro' ? 6000 : 3200) {
  const id = ++nAviso;
  mudar({ avisos: [...E.avisos.filter(a => a.texto !== texto), { id, texto, tipo }].slice(-3) });
  setTimeout(() => mudar({ avisos: E.avisos.filter(a => a.id !== id) }), ms);
}
/** Abre uma pergunta e devolve o que a pessoa escolheu (null se desistiu). */
export function perguntar(p) {
  return new Promise(ok => {
    const id = uuid();
    mudar({ dialogos: [...E.dialogos, { id, ...p, responder: v => { mudar({ dialogos: E.dialogos.filter(x => x.id !== id) }); ok(v); } }] });
  });
}
export async function tentar(f, ok) {
  try { const r = await f(); if (ok) aviso(ok); return r ?? true; } catch (e) { aviso(e.message || 'Algo deu errado.', 'erro'); return null; }
}
export const ir = rota => { if (location.hash !== '#' + rota) location.hash = rota; else mudar({ rota }); };

/** Só existe dentro do APK (Android) e do .exe (PC): salvar, imprimir e compartilhar pelo sistema. */
export const nativo = window.TampinhaApp;
export async function baixar(nome, conteudo, tipo = 'application/octet-stream', quieto = false) {
  const dizer = quieto ? () => {} : aviso;
  const b = conteudo instanceof Blob ? conteudo : new Blob([conteudo], { type: tipo });
  if (nativo?.salvarParte) { // no Android vai em pedaços pequenos, para caber na memória
    const u = new Uint8Array(await b.arrayBuffer()), P = 393216;
    nativo.salvarInicio();
    for (let i = 0; i < u.length; i += P) { let t = ''; for (let j = i; j < Math.min(u.length, i + P); j += 8192) t += String.fromCharCode(...u.subarray(j, Math.min(u.length, i + P, j + 8192))); nativo.salvarParte(btoa(t)); }
    return nativo.salvarFim(nome.replace(/[\\/:*?"<>|]/g, '-'), b.type || tipo) ? dizer('Salvo na pasta Downloads: ' + nome) : dizer('Não consegui salvar o arquivo.', 'erro');
  }
  if (nativo?.salvar) { const n = await nativo.salvar(nome, new Uint8Array(await b.arrayBuffer())); return n ? dizer('Salvo na pasta Downloads: ' + n) : dizer('Não consegui salvar o arquivo.', 'erro'); }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(b);
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

export async function copiar(t, ok) {
  try { await navigator.clipboard.writeText(t); } catch { const a = document.createElement('textarea'); a.value = t; (document.querySelector('dialog[open]') || document.body).append(a); a.select(); const foi = document.execCommand('copy'); a.remove(); if (!foi) return aviso('Não consegui copiar.', 'erro'); }
  aviso(ok);
}

/** Reduz a foto no próprio aparelho antes de enviar (fica com uns 20 KB). */
export async function reduzirFoto(arquivo, lado = 360) {
  const img = await createImageBitmap(arquivo).catch(() => { throw new Error('Não consegui abrir esta imagem.'); });
  const k = Math.max(lado / img.width, lado / img.height), c = document.createElement('canvas');
  c.width = c.height = lado;
  const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, lado, lado);
  x.drawImage(img, (lado - img.width * k) / 2, (lado - img.height * k) / 2, img.width * k, img.height * k);
  const w = c.toDataURL('image/webp', 0.8);
  return w.startsWith('data:image/webp') ? w : c.toDataURL('image/jpeg', 0.8);
}
// O .exe avisa quando o PDF do relatório ficou pronto.
if (nativo?.pdf) addEventListener('message', e => { if (e.source === window && e.data?.tampinha === 'pdf') e.data.nome ? aviso('Salvo na pasta Downloads: ' + e.data.nome) : aviso('Não consegui criar o PDF.', 'erro'); });
