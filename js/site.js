import { terreno } from './terreno.js';
import { trilha } from './trilha.js';

const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const calmo = matchMedia('(prefers-reduced-motion: reduce)');
const topo = $('.topo'), menu = $('.menu'), troca = $('.lamina-troca'), aviso = $('.aviso-troca');
let desliga = [], tons = [], esticas = [], desmontas = [];

/* ---------- rolagem: tom do topo, títulos que esticam, raposa que se encaixa ---------- */
let yAntes = scrollY, pedido = 0;
const entre = (v) => Math.min(1, Math.max(0, v));
const suave = (t) => 1 - (1 - t) ** 3;
function aoRolar() {
  pedido = 0;
  const y = scrollY, h = innerHeight;
  topo.classList.toggle('no-alto', y < 8);
  if (Math.abs(y - yAntes) > 6) { topo.classList.toggle('escondido', y > yAntes && y > 120); yAntes = y; }
  const sob = tons.find((s) => { const r = s.getBoundingClientRect(); return r.top <= 34 && r.bottom > 34; });
  if (sob && topo.dataset.tom !== sob.dataset.tom) topo.dataset.tom = sob.dataset.tom;
  if (calmo.matches) return;
  for (const e of esticas) { const r = e.getBoundingClientRect(); if (r.top < h * 1.1 && r.bottom > 0) e.style.setProperty('--larg', (50 + 100 * suave(entre((h - r.top) / (h * 0.55)))).toFixed(1)); }
  for (const e of desmontas) { const r = e.parentElement.getBoundingClientRect(); if (r.top < h * 1.2 && r.bottom > -h) e.style.setProperty('--p', suave(entre((h * 0.95 - r.top) / (h * 0.8))).toFixed(3)); }
}
const rolou = () => { pedido ||= requestAnimationFrame(aoRolar); };
addEventListener('scroll', rolou, { passive: true });
addEventListener('resize', rolou);

/* ---------- faixas de jogos ---------- */
function faixas(ul) {
  const itens = $$('.faixa', ul);
  const abre = (li) => itens.forEach((i) => { const s = i === li; i.classList.toggle('aberta', s); $('.faixa-abre', i).setAttribute('aria-expanded', s); });
  const largo = matchMedia('(min-width: 860px) and (hover: hover)');
  let espera;
  for (const li of itens) {
    $('.faixa-abre', li).addEventListener('click', () => abre(li));
    li.addEventListener('focusin', () => abre(li));
    li.addEventListener('pointerenter', () => { if (largo.matches) { clearTimeout(espera); espera = setTimeout(() => abre(li), 70); } });
  }
}

/* ---------- telefone que mostra a instalação ---------- */
function telefone(tel) {
  const tela = $('.telefone-tela', tel), passos = $$('.passos li', tel.parentElement);
  let n = 1, relogio, manual = false;
  const vai = (p) => { n = p; tela.dataset.passo = p; passos.forEach((li, i) => li.classList.toggle('ativo', i === p - 1)); };
  const anda = () => { relogio = setTimeout(() => { if (n < 4) { vai(n + 1); anda(); } }, 3200); };
  passos.forEach((li, i) => $('button', li).addEventListener('click', () => { manual = true; clearTimeout(relogio); vai(i + 1); }));
  const io = new IntersectionObserver(([e]) => { clearTimeout(relogio); if (e.isIntersecting && !manual && !calmo.matches) { vai(1); anda(); } }, { threshold: 0.5 });
  io.observe(tel);
  return () => { io.disconnect(); clearTimeout(relogio); };
}

/* ---------- filtro do catálogo ---------- */
function filtros(grupo) {
  const itens = $$('.grade li');
  grupo.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const aplica = () => {
      $$('button', grupo).forEach((x) => x.setAttribute('aria-pressed', x === b));
      itens.forEach((li) => { li.hidden = !!b.dataset.filtro && li.dataset.plataforma !== b.dataset.filtro; });
    };
    if (document.startViewTransition && !calmo.matches) document.startViewTransition(aplica); else aplica();
  });
}

/* ---------- galeria: toque numa imagem pra ver grande, deslize ou use as setas ---------- */
function galeria(sec) {
  const botoes = $$('[data-amplia]', sec), seta = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const d = document.createElement('dialog');
  d.className = 'amplia'; d.setAttribute('aria-label', sec.getAttribute('aria-label'));
  d.innerHTML = `<div class="amplia-topo"><span></span><button type="button" data-fecha>Fechar</button></div><ul></ul><div class="amplia-pe"><button type="button" data-anda="-1" aria-label="Imagem anterior">${seta('m15 5-7 7 7 7')}</button><p aria-live="polite"></p><button type="button" data-anda="1" aria-label="Próxima imagem">${seta('m9 5 7 7-7 7')}</button></div>`;
  const trilho = $('ul', d), conta = $('span', d), texto = $('p', d), [antes, depois] = $$('[data-anda]', d);
  for (const b of botoes) { const li = document.createElement('li'); li.append($('img', b).cloneNode()); trilho.append(li); }
  let i = -1;
  const marca = (n) => {
    if (n === i) return;
    i = n; conta.textContent = `${n + 1} de ${botoes.length}`; texto.textContent = $('img', botoes[n]).alt;
    antes.disabled = n === 0; depois.disabled = n === botoes.length - 1;
  };
  const vaiPara = (n, suave = true) => {
    n = Math.max(0, Math.min(botoes.length - 1, n));
    trilho.scrollTo({ left: n * trilho.clientWidth, behavior: suave && !calmo.matches ? 'smooth' : 'instant' });
    if (!suave) marca(n);
  };
  trilho.addEventListener('scroll', () => { if (d.open && trilho.clientWidth) marca(Math.round(trilho.scrollLeft / trilho.clientWidth)); }, { passive: true });
  botoes.forEach((b, n) => b.addEventListener('click', () => { i = -1; d.showModal(); vaiPara(n, false); }));
  d.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b?.dataset.anda) vaiPara(i + Number(b.dataset.anda));
    else if (b || !e.target.closest('img, .amplia-topo, .amplia-pe')) d.close();
  });
  d.addEventListener('keydown', (e) => { const p = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (p) { e.preventDefault(); vaiPara(i + p); } });
  d.addEventListener('close', () => botoes[i]?.focus());
  const ajusta = () => { if (d.open) { const n = i; i = -1; vaiPara(n, false); } };
  addEventListener('resize', ajusta);
  document.body.append(d);
  return () => { removeEventListener('resize', ajusta); d.remove(); };
}

/* ---------- liga tudo que existe na página atual ---------- */
function liga(primeira) {
  desliga.forEach((f) => f()); desliga = [];
  tons = $$('main [data-tom], .rodape'); esticas = $$('.estica'); desmontas = $$('.desmonta');
  const raposa = $('.abertura-raposa');
  if (raposa) { raposa.classList.add('entra'); $('.abertura-letreiro')?.classList.add('entra'); }
  const t = $('.terreno');
  if (t) desliga.push(terreno(t, { espera: raposa ? 900 : primeira ? 100 : 350 }));
  $$('.faixas').forEach(faixas); $$('.filtros').forEach(filtros);
  $$('.telefone').forEach((x) => desliga.push(telefone(x)));
  $$('.galeria').forEach((x) => desliga.push(galeria(x)));
  const tr = $('.trilha'); if (tr) desliga.push(trilha(tr));
  // o trailer começa sozinho quando aparece e para quando sai da tela; os controles continuam com a pessoa
  $$('.trailer video').forEach((v) => {
    if (calmo.matches || navigator.connection?.saveData) return;
    let parou = false, porMim = false;
    v.addEventListener('pause', () => { if (!porMim && !v.seeking) parou = true; porMim = false; });
    v.addEventListener('play', () => { parou = false; });
    const olho = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !parou) v.play().catch(() => {});
      else if (!e.isIntersecting && !v.paused) { porMim = true; v.pause(); }
    }, { threshold: .45 });
    olho.observe(v); desliga.push(() => olho.disconnect());
  });
  $$('[data-video]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    const f = document.createElement('iframe');
    f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(a.dataset.video)}?autoplay=1`; f.allow = 'autoplay; fullscreen; encrypted-media'; f.title = 'Trailer';
    a.replaceWith(f);
  }));
  yAntes = scrollY; aoRolar();
}

/* ---------- navegação: a lâmina cobre, a página troca, a lâmina sai ---------- */
const guardadas = new Map();
const busca = (url) => {
  if (!guardadas.has(url)) guardadas.set(url, fetch(url).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); }).catch((e) => { guardadas.delete(url); throw e; }));
  return guardadas.get(url);
};
const interno = (a) => {
  if (!a || a.target || a.hasAttribute('download') || a.hasAttribute('data-apk')) return null;
  const u = new URL(a.href, document.baseURI);
  if (u.origin !== new URL(document.baseURI).origin || !/(\.html|\/)$/.test(u.pathname)) return null;
  return u;
};
const espera = (ms) => new Promise((r) => setTimeout(r, calmo.matches ? 0 : ms));
let aqui = new URL('.', document.baseURI).href + (location.pathname.split('/').pop() || 'index.html'), indo = false;

async function vai(u, guarda = true) {
  if (indo) return;
  indo = true;
  const semHash = u.href.split('#')[0];
  try {
    const pagina = busca(semHash); pagina.catch(() => {});
    troca.className = 'lamina-troca cobre';
    const [html] = await Promise.all([pagina, espera(520)]);
    const doc = new DOMParser().parseFromString(html, 'text/html'), novo = $('main', doc);
    if (!novo) throw new Error('página sem conteúdo');
    if (guarda) { try { history.pushState({ gf: 1 }, '', u.href); } catch {} }
    aqui = semHash;
    $('main').replaceWith(document.adoptNode(novo));
    document.title = doc.title; document.body.dataset.pagina = doc.body.dataset.pagina;
    for (const s of ['.topo-nav', '.menu nav']) { const de = $(s, doc); if (de) $(s).innerHTML = de.innerHTML; }
    scrollTo({ top: 0, behavior: 'instant' });
    topo.classList.remove('escondido');
    liga(false);
    const alvo = u.hash && document.getElementById(u.hash.slice(1));
    if (alvo) alvo.scrollIntoView({ behavior: 'instant' });
    $('main').focus({ preventScroll: true });
    aviso.textContent = doc.title;
    troca.className = 'lamina-troca revela';
    await espera(520);
    troca.className = 'lamina-troca';
    indo = false;
  } catch {
    location.href = u.href; // sem a troca suave, o link continua funcionando
  }
}

document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest?.('a[href]'), u = interno(a);
  if (a?.closest('.menu')) menu.close();
  if (!u) return;
  const mesma = u.href.split('#')[0] === aqui;
  if (mesma && u.hash) { const alvo = document.getElementById(u.hash.slice(1)); if (alvo) { e.preventDefault(); alvo.scrollIntoView(); } return; }
  e.preventDefault();
  if (mesma) scrollTo({ top: 0 }); else vai(u);
});
document.addEventListener('pointerover', (e) => { const u = interno(e.target.closest?.('a[href]')); if (u && u.href.split('#')[0] !== aqui) busca(u.href.split('#')[0]).catch(() => {}); }, { passive: true });
addEventListener('popstate', () => { const u = new URL(location.href); if (u.href.split('#')[0] !== aqui) vai(u, false); });

/* ---------- menu ---------- */
$('.topo-menu').addEventListener('click', () => menu.showModal());
$('.menu-fechar').addEventListener('click', () => menu.close());

liga(true);
