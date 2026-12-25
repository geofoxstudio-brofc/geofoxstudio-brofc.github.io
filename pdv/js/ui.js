// Componentes visuais usados por todas as telas.
import { html, useState, useEffect, useLayoutEffect, useRef, useMemo, E, mudar, brl, r2, aviso, numero, CORES, nativo } from './base.js';
import icones from './icones.js';
import { autorizar, consultar } from './sessao.js';

export const Icone = ({ n, t = 20 }) => html`<svg class="icone" width=${t} height=${t} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" dangerouslySetInnerHTML=${{ __html: icones[n] || '' }}></svg>`;

// A tampinha de garrafa, com 21 dentes como a de verdade: é o avatar das pessoas.
const DENTES = (() => {
  let p = '';
  for (let i = 0; i < 21; i++) {
    const a = k => ((i + k) / 21) * 2 * Math.PI, pt = (k, r) => `${(50 + r * Math.cos(a(k))).toFixed(2)} ${(50 + r * Math.sin(a(k))).toFixed(2)}`;
    p += `${i ? 'L' : 'M'}${pt(0, 44)}Q${pt(0.25, 51)} ${pt(0.5, 49)}Q${pt(0.75, 51)} ${pt(1, 44)}`;
  }
  return p + 'Z';
})();
export const Tampinha = ({ cor = '#FFB81C', texto = '', foto, t = 40 }) => html`<svg class="tampinha" width=${t} height=${t} viewBox="0 0 100 100" aria-hidden="true">
  <path d=${DENTES} fill=${cor}/><circle cx="50" cy="50" r="36" fill="#fff" fill-opacity=".16"/><circle cx="50" cy="50" r="36" fill="none" stroke="#000" stroke-opacity=".16" stroke-width="1.5"/>
  ${foto ? html`<image href=${foto} x="15" y="15" width="70" height="70" style="clip-path:circle(50%)"/>` : html`<text x="50" y="51" dominant-baseline="central" text-anchor="middle" fill="#fff" font-size=${texto.length > 1 ? 32 : 42} font-weight="800">${texto}</text>`}
</svg>`;
/** A marca do sistema: a mesma imagem do ícone. */
export const Logo = ({ t = 40 }) => html`<img class="logo" src=${t > 64 ? 'icones/icone-512.png' : 'icones/icone-192.png'} width=${t} height=${t} alt=""/>`;
export const Pessoa = ({ u, t = 40 }) => html`<${Tampinha} cor=${u?.cor} foto=${E.fotos.get(u?.foto_id)} texto=${(u?.nome || '?')[0].toUpperCase()} t=${t}/>`;

// Etiqueta de gôndola: preço grande, centavos no alto.
export const Etiqueta = ({ v, classe = '' }) => { const [a, b] = Math.abs(r2(v || 0)).toLocaleString('pt-BR', { minimumFractionDigits: 2 }).split(','); return html`<span class=${'etiqueta ' + classe} aria-label=${brl(v)}><small>${v < 0 ? '-' : ''}R$</small><b>${a}</b><sup>,${b}</sup></span>`; };

export function Modal({ titulo, aoFechar, children, rodape, classe = '', fixo }) {
  const ref = useRef();
  useLayoutEffect(() => { // na hora, para não perder a primeira tecla
    const d = ref.current;
    d.showModal();
    const foco = d.querySelector('[data-foco]');
    if (foco && !E.toque) foco.focus(); else d.focus();
    return () => d.close();
  }, []);
  return html`<dialog ref=${ref} class=${classe} tabindex="-1" onCancel=${e => { e.preventDefault(); if (!fixo) aoFechar?.(); }} onMouseDown=${e => { if (e.target === ref.current && !fixo && E.pc) aoFechar?.(); }}>
    <div class="folha"><header><h2>${titulo}</h2>${aoFechar && html`<button type="button" class="icone-so" aria-label="Fechar" onClick=${aoFechar}><${Icone} n="fechar"/></button>`}</header>
    <div class="corpo">${children}</div>${rodape && html`<footer>${rodape}</footer>`}</div></dialog>`;
}

export const Campo = ({ rotulo, dica, children, classe = '' }) => html`<label class=${'campo ' + classe}><span>${rotulo}</span>${children}${dica && html`<small>${dica}</small>`}</label>`;
export const Texto = ({ v, mudar: f, ...p }) => html`<input type="text" autocomplete="off" value=${v ?? ''} onInput=${e => f(e.target.value)} ...${p}/>`;
/** Dinheiro digitado como em maquininha: 1250 vira 12,50. */
// O cursor vai sempre para o fim: os números entram pela direita, como na maquininha.
const aoFim = ({ target: t }) => { if (t.selectionStart === t.selectionEnd) t.setSelectionRange(t.value.length, t.value.length); };
export function Valor({ v, mudar: f, ...p }) {
  const t = v === null || v === undefined || v === '' ? '' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return html`<input class="valor" type="text" inputmode="numeric" autocomplete="off" placeholder="0,00" value=${t} onFocus=${e => e.target.select()} onBeforeInput=${aoFim}
    onInput=${e => { const n = e.target.value.replace(/\D/g, '').slice(-9); const x = n ? Number(n) / 100 : null; f(x); e.target.value = x === null ? '' : x.toLocaleString('pt-BR', { minimumFractionDigits: 2 }); }} ...${p}/>`;
}
/** Quantidade: aceita vírgula. */
export function Quantidade({ v, mudar: f, ...p }) {
  const [t, setT] = useState(null);
  return html`<input class="valor" type="text" inputmode="decimal" autocomplete="off" value=${t ?? (v === null || v === undefined ? '' : String(v).replace('.', ','))} onFocus=${e => e.target.select()}
    onInput=${e => { setT(e.target.value); f(numero(e.target.value)); }} onBlur=${() => setT(null)} ...${p}/>`;
}
export const Escolha = ({ v, mudar: f, opcoes, rotulo }) => html`<div class="escolha" role="radiogroup" aria-label=${rotulo}>${Object.entries(opcoes).map(([k, r]) => html`<button type="button" role="radio" aria-checked=${v === k} class=${v === k ? 'ativo' : ''} onClick=${() => f(k)}>${r}</button>`)}</div>`;
export const Chave = ({ v, mudar: f, rotulo, dica }) => html`<label class="chave"><input type="checkbox" checked=${!!v} onChange=${e => f(e.target.checked)}/><span>${rotulo}${dica && html`<small>${dica}</small>`}</span></label>`;
export const Cores = ({ v, mudar: f }) => html`<div class="cores" role="radiogroup" aria-label="Cor">${CORES.map(c => html`<button type="button" role="radio" aria-checked=${v === c} aria-label=${'Cor ' + c} class=${v === c ? 'ativo' : ''} style=${{ background: c }} onClick=${() => f(c)}></button>`)}</div>`;
export const Busca = ({ v, mudar: f, dica = 'Buscar', ...p }) => html`<div class="busca"><${Icone} n="busca"/><input type="search" enterkeyhint="search" autocomplete="off" aria-label=${dica} placeholder=${dica} value=${v} onInput=${e => f(e.target.value)} ...${p}/></div>`;
export const Vazio = ({ icone = 'busca', titulo, texto, children }) => html`<div class="vazio"><${Icone} n=${icone} t="36"/><h3>${titulo}</h3>${texto && html`<p>${texto}</p>`}${children}</div>`;
export const Selo = ({ tipo = '', children }) => html`<span class=${'selo ' + tipo}>${children}</span>`;
export const Botao = ({ n, children, tipo = '', ...p }) => html`<button type="button" class=${'botao ' + tipo} ...${p}>${n && html`<${Icone} n=${n} t="18"/>`}<span>${children}</span></button>`;

/** Tabela no PC e cartões no celular, a partir das mesmas colunas. */
export function Lista({ colunas, linhas, abrir, cartao, vazio, passo = 60 }) {
  const [n, setN] = useState(passo);
  if (!linhas.length) return vazio || html`<${Vazio} titulo="Nada por aqui"/>`;
  const vis = linhas.slice(0, n), cols = colunas.filter(Boolean);
  const mais = linhas.length > n && html`<button type="button" class="botao largo" onClick=${() => setN(n + passo * 2)}>Mostrar mais (${linhas.length - n})</button>`;
  const tecla = l => e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); abrir?.(l); } };
  if (E.pc) return html`<div class="tabela"><table><thead><tr>${cols.map(c => html`<th class=${c.num ? 'num' : ''}>${c.t}</th>`)}</tr></thead>
    <tbody>${vis.map((l, i) => html`<tr key=${l.id ?? i} class=${abrir ? 'clica' : ''} tabindex=${abrir ? 0 : null} onClick=${() => abrir?.(l)} onKeyDown=${tecla(l)}>${cols.map(c => html`<td class=${c.num ? 'num' : ''}>${c.v(l)}</td>`)}</tr>`)}</tbody></table></div>${mais}`;
  return html`<ul class="cartoes">${vis.map((l, i) => html`<li key=${l.id ?? i} class=${abrir ? 'clica' : ''} role=${abrir ? 'button' : null} tabindex=${abrir ? 0 : null} onClick=${() => abrir?.(l)} onKeyDown=${tecla(l)}>${cartao ? cartao(l) : html`<dl>${cols.map(c => html`<div><dt>${c.t}</dt><dd>${c.v(l)}</dd></div>`)}</dl>`}</li>`)}</ul>${mais}`;
}

/** Consulta ao servidor que se atualiza sozinha quando algo muda. */
export function useConsulta(fn, args, vivo = true) {
  const [r, setR] = useState({});
  const chave = JSON.stringify(args), vez = useRef(0);
  const buscar = () => { const v = ++vez.current; return consultar(fn, args).then(dados => v === vez.current && setR({ dados }), e => v === vez.current && setR(x => ({ ...x, erro: e.message }))); };
  useEffect(() => { if (args) buscar(); }, [fn, chave, vivo ? E.pulso : 0, E.online]);
  return { ...r, recarregar: buscar };
}
export const Espera = ({ q, children }) => (q.dados ? children(q.dados) : q.erro ? html`<${Vazio} icone="semnuvem" titulo="Não deu para carregar" texto=${q.erro}><button type="button" class="botao" onClick=${q.recarregar}>Tentar de novo</button><//>` : html`<div class="girando" role="status">Carregando…</div>`);

export function Teclado({ aoTeclar }) {
  return html`<div class="teclado">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => html`<button type="button" onClick=${() => aoTeclar(String(n))}>${n}</button>`)}<span></span><button type="button" onClick=${() => aoTeclar('0')}>0</button><button type="button" aria-label="Apagar" onClick=${() => aoTeclar('<')}><${Icone} n="apagar" t="26"/></button></div>`;
}
export function Pin({ aoEnviar, botao = 'Entrar', esperando }) {
  const [pin, setPin] = useState(''), atual = useRef('');
  const pos = v => { atual.current = v; setPin(v); };
  const tecla = k => { if (esperando) return; if (k === '<') pos(atual.current.slice(0, -1)); else if (k === 'ok') { if (atual.current.length >= 4) { const v = atual.current; pos(''); aoEnviar(v); } } else if (atual.current.length < 6) { const v = atual.current + k; if (v.length === 6) { pos(''); aoEnviar(v); } else pos(v); } };
  const f = useRef(); f.current = tecla;
  useLayoutEffect(() => {
    const g = e => { if (e.ctrlKey || e.metaKey || /SELECT|INPUT|TEXTAREA/.test(e.target.tagName)) return; const k = /^\d$/.test(e.key) ? e.key : e.key === 'Backspace' ? '<' : e.key === 'Enter' && !/BUTTON/.test(e.target.tagName) ? 'ok' : null; if (k) { e.preventDefault(); f.current(k); } };
    addEventListener('keydown', g); return () => removeEventListener('keydown', g);
  }, []);
  return html`<div class="pin"><div class="bolinhas" role="status" aria-label=${pin.length + ' números digitados'}>${[0, 1, 2, 3, 4, 5].map(i => html`<i class=${i < pin.length ? 'cheia' : ''}></i>`)}</div>
    <${Teclado} aoTeclar=${tecla}/><button type="button" class="botao principal largo" disabled=${pin.length < 4 || esperando} onClick=${() => tecla('ok')}>${esperando ? 'Conferindo…' : botao}</button></div>`;
}

function Pergunta({ d }) {
  const [texto, setTexto] = useState(''), [quem, setQuem] = useState(d.admins?.[0]?.id), [esp, setEsp] = useState(false), [erro, setErro] = useState('');
  if (d.pin) return html`<${Modal} titulo=${d.titulo || 'Autorização do Admin'} classe="estreito" aoFechar=${() => d.responder(null)}>
    ${d.motivos?.length > 0 && html`<ul class="motivos">${d.motivos.map(m => html`<li><${Icone} n="alerta" t="18"/>${m}</li>`)}</ul>`}
    ${d.admins.length > 1 ? html`<${Campo} rotulo="Quem autoriza"><select value=${quem} onChange=${e => setQuem(e.target.value)}>${d.admins.map(a => html`<option value=${a.id}>${a.nome}</option>`)}</select><//>` : html`<p class="centro">PIN de <b>${d.admins[0]?.nome}</b></p>`}
    ${erro && html`<p class="erro" role="alert">${erro}</p>`}
    <${Pin} botao="Autorizar" esperando=${esp} aoEnviar=${async pin => { setEsp(true); setErro(''); try { d.responder(await autorizar(d.op, quem, pin)); } catch (e) { setErro(e.message); } setEsp(false); }}/><//>`;
  const enviar = e => { e?.preventDefault(); if (d.motivo && !texto.trim()) return setErro('Escreva o motivo para continuar.'); d.responder(d.motivo ? texto.trim() : true); };
  return html`<${Modal} titulo=${d.titulo} classe="estreito" aoFechar=${() => d.responder(null)} rodape=${html`<button type="button" class="botao" onClick=${() => d.responder(null)}>${d.nao || 'Voltar'}</button><button type="button" data-foco=${!d.motivo} class=${'botao ' + (d.perigo ? 'perigo' : 'principal')} onClick=${enviar}>${d.botao || 'Confirmar'}</button>`}>
    ${d.texto && html`<p>${d.texto}</p>`}${d.motivos?.length > 0 && html`<ul class="motivos">${d.motivos.map(m => html`<li><${Icone} n="alerta" t="18"/>${m}</li>`)}</ul>`}
    ${d.motivo && html`<form onSubmit=${enviar}><${Campo} rotulo=${d.motivo}><input data-foco value=${texto} onInput=${e => setTexto(e.target.value)}/><//></form>`}${erro && html`<p class="erro" role="alert">${erro}</p>`}<//>`;
}
export const Perguntas = () => E.dialogos.map(d => html`<${Pergunta} key=${d.id} d=${d}/>`);
export function Avisos() {
  const ref = useRef();
  useEffect(() => { const el = ref.current; try { if (el.matches(':popover-open')) el.hidePopover(); if (E.avisos.length) el.showPopover(); } catch {} }, [E.avisos.map(a => a.id).join()]);
  return html`<div ref=${ref} class="avisos" popover="manual" role="status" aria-live="polite">${E.avisos.map(a => html`<div key=${a.id} class=${'aviso ' + a.tipo}><${Icone} n=${a.tipo === 'ok' ? 'certo' : 'alerta'}/><span>${a.texto}</span></div>`)}</div>`;
}

/** Gráfico de colunas simples, com o valor escrito em cada dia. */
export function Colunas({ dados }) {
  const max = Math.max(1, ...dados.map(d => d.valor));
  return html`<div class="colunas" role="img" aria-label=${dados.map(d => d.rotulo + ': ' + brl(d.valor)).join('; ')}>${dados.map(d => html`<div title=${brl(d.valor)}><span>${d.valor ? Math.round(d.valor).toLocaleString('pt-BR') : ''}</span><i style=${{ height: (d.valor / max) * 100 + '%' }} class=${d.destaque ? 'destaque' : ''}></i><small>${d.rotulo}</small></div>`)}</div>`;
}

export function EscolherFoto({ foto, mudar: f, rotulo = 'Foto' }) {
  const ler = async e => { const a = e.target.files[0]; e.target.value = ''; if (a) try { const { reduzirFoto } = await import('./base.js'); f(await reduzirFoto(a)); } catch (x) { aviso(x.message, 'erro'); } };
  return html`<div class="escolher-foto"><label class="quadro" tabindex="0">${foto ? html`<img src=${foto} alt=""/>` : html`<${Icone} n="camera" t="28"/>`}<input type="file" accept="image/*" aria-label=${rotulo} onChange=${ler}/></label>
    ${foto ? html`<button type="button" class="link" onClick=${() => f('')}>Tirar foto</button>` : html`<small>${rotulo}</small>`}</div>`;
}

/** Leitor de código pela câmera. "varios" continua lendo até fechar. */
export function Leitor({ aoLer, aoFechar, varios, qr }) {
  const video = useRef(), [erro, setErro] = useState(''), [ultimo, setUltimo] = useState('');
  useEffect(() => {
    let vivo = true, fluxo, antes = '', quando = 0;
    (async () => {
      try { fluxo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } }); }
      catch { return setErro(`Não consegui abrir a câmera. Libere o acesso à câmera nas permissões do ${nativo ? 'aplicativo' : 'navegador'}.`); }
      if (!vivo) return fluxo.getTracks().forEach(t => t.stop());
      video.current.srcObject = fluxo; await video.current.play().catch(() => {});
      let achar;
      const formats = qr ? ['qr_code'] : ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf'], tem = 'BarcodeDetector' in window && !nativo ? await BarcodeDetector.getSupportedFormats().catch(() => []) : [];
      if (formats.every(f => tem.includes(f))) { const det = new BarcodeDetector({ formats }); achar = async () => (await det.detect(video.current))[0]?.rawValue; }
      else {
        const z = await import('../vendor/leitor.js');
        z.prepareZXingModule({ overrides: { locateFile: () => new URL('../vendor/leitor.wasm', import.meta.url).href } });
        const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
        achar = async () => { const v = video.current; if (!v?.videoWidth) return; c.width = v.videoWidth; c.height = v.videoHeight; x.drawImage(v, 0, 0); return (await z.readBarcodes(x.getImageData(0, 0, c.width, c.height), { formats: qr ? ['QRCode'] : ['EAN13', 'EAN8', 'UPCA', 'UPCE', 'Code128', 'Code39', 'ITF'], maxNumberOfSymbols: 1 }))[0]?.text; };
      }
      while (vivo) {
        const c = await achar().catch(() => null);
        if (vivo && c && (c !== antes || Date.now() - quando > 1800)) { antes = c; quando = Date.now(); navigator.vibrate?.(60); apito(); setUltimo(c); aoLer(c); if (!varios) break; }
        await new Promise(r => setTimeout(r, 120));
      }
    })();
    return () => { vivo = false; fluxo?.getTracks().forEach(t => t.stop()); };
  }, []);
  return html`<${Modal} titulo=${qr ? 'Escanear QR Code' : 'Ler código de barras'} classe="leitor" aoFechar=${aoFechar}>${erro ? html`<${Vazio} icone="camera" titulo="Câmera indisponível" texto=${erro}/>` : html`<div class=${qr ? 'visor alvo' : 'visor'}><video ref=${video} playsinline muted></video><i></i></div><p class="centro">${qr ? 'No PC da loja, abra Conectar dispositivos e aponte a câmera para o QR Code.' : ultimo ? 'Último código: ' + ultimo : 'Aponte a câmera para o código.'}</p>`}<//>`;
}
let som;
export function apito() { try { som ??= new AudioContext(); const o = som.createOscillator(), g = som.createGain(); o.frequency.value = 1400; g.gain.value = 0.06; o.connect(g).connect(som.destination); o.start(); o.stop(som.currentTime + 0.08); } catch {} }

export const Titulo = ({ t, children }) => html`<div class="titulo"><h1>${t}</h1><div class="acoes">${children}</div></div>`;
export function usePeriodo(inicial = 'hoje') { return useState(() => ({ p: inicial, ...PERIODOS[inicial][1]() })); }
import { iso, somaDias } from './base.js';
const mes = (n, fim) => { const h = new Date(); return iso(fim ? new Date(h.getFullYear(), h.getMonth() + n + 1, 0) : new Date(h.getFullYear(), h.getMonth() + n, 1)); };
export const PERIODOS = {
  hoje: ['Hoje', () => ({ de: iso(), ate: iso() })], ontem: ['Ontem', () => ({ de: somaDias(-1), ate: somaDias(-1) })], sete: ['7 dias', () => ({ de: somaDias(-6), ate: iso() })],
  mes: ['Este mês', () => ({ de: mes(0), ate: mes(0, true) })], passado: ['Mês passado', () => ({ de: mes(-1), ate: mes(-1, true) })], outro: ['Escolher datas', () => ({})],
};
export const Periodo = ({ v, mudar: f }) => html`<div class="periodo"><select aria-label="Período" value=${v.p} onChange=${e => f({ ...v, p: e.target.value, ...PERIODOS[e.target.value][1]() })}>${Object.entries(PERIODOS).map(([k, [r]]) => html`<option value=${k}>${r}</option>`)}</select>
  ${v.p === 'outro' && html`<input type="date" aria-label="De" value=${v.de} max=${v.ate} onChange=${e => e.target.value && f({ ...v, de: e.target.value })}/><input type="date" aria-label="Até" value=${v.ate} min=${v.de} onChange=${e => e.target.value && f({ ...v, ate: e.target.value })}/>`}</div>`;
