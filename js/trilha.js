// Trilha da raposa: minijogo de um botão. Segure para pesar na descida, solte para voar.
const CHAVE = 'geofox-trilha-recorde';
const GRAVIDADE = 620, PESO = 2300, MINIMA = 150, MAXIMA = 980, PASSO = 1 / 120, METRO = 22;

export function trilha(secao) {
  const canvas = secao.querySelector('canvas'), c = canvas.getContext('2d');
  const $ = (s) => secao.querySelector(s);
  const dist = $('[data-dist]'), rec = $('[data-recorde]'), fim = $('[data-fim]'), jogar = $('[data-jogar]');
  const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const laminas = [...document.querySelectorAll('.topo-marca .lamina')].map((p) => new Path2D(p.getAttribute('d')));
  let L = 0, A = 0, dpr = 1, quadro = 0, antes = 0, sobra = 0, visivel = false, jogando = false, segurando = false;
  let morros, eu, nevoa, tempo, rastro, ondas, camera, recorde = 0;
  try { recorde = +localStorage.getItem(CHAVE) || 0; } catch {}
  rec.textContent = recorde;

  /* relevo: picos e vales alternados, ligados por meia volta de cosseno */
  const cria = () => { morros = [{ x: -900, y: 0 }, { x: -200, y: -70 }, { x: 260, y: 60 }]; };
  const estende = (ate) => {
    while (morros.at(-1).x < ate) {
      const n = morros.length, u = morros.at(-1), dif = Math.min(1, u.x / 26000);
      const pico = n % 2 === 1;
      morros.push({ x: u.x + 210 + Math.random() * (170 + 90 * dif), y: pico ? -50 - Math.random() * (80 + 70 * dif) : 50 + Math.random() * (60 + 50 * dif) });
    }
    while (morros.length > 4 && morros[1].x < eu.x - 1600) morros.shift(), morros.shift();
  };
  const trecho = (x) => { let i = morros.length - 2; while (i > 0 && morros[i].x > x) i--; return i; };
  const chao = (x) => { const i = trecho(x), a = morros[i], b = morros[i + 1], t = Math.min(1, Math.max(0, (x - a.x) / (b.x - a.x))); return a.y + (b.y - a.y) * (1 - Math.cos(t * Math.PI)) / 2; };
  const rampa = (x) => (chao(x + 1) - chao(x - 1)) / 2;

  const reinicia = () => {
    cria(); eu = { x: 0, y: 0, vx: 260, vy: 0, ar: false, ang: 0 };
    estende(3000); eu.y = chao(0);
    nevoa = -520; tempo = 0; rastro = []; ondas = []; sobra = 0; camera = null;
  };

  const passo = (dt) => {
    tempo += dt;
    const pesa = jogando ? segurando : rampa(eu.x + eu.vx * 0.06) > 0.04;
    eu.vy += (pesa ? PESO : GRAVIDADE) * dt;
    eu.x += eu.vx * dt; eu.y += eu.vy * dt;
    const y = chao(eu.x);
    if (eu.y >= y) {
      const s = rampa(eu.x), n = Math.hypot(1, s), v = Math.hypot(eu.vx, eu.vy) || 1;
      let ao = (eu.vx + eu.vy * s) / n;
      if (eu.ar && eu.voo > 0.25) {
        const bom = ao / v > 0.965 && s > 0.05;
        if (bom) ao *= 1.05;
        ondas.push({ x: eu.x, y, t: 0, bom });
      }
      ao = Math.min(MAXIMA, Math.max(MINIMA, ao * (1 - 0.07 * dt)));
      eu.vx = ao / n; eu.vy = (ao * s) / n; eu.y = y; eu.ar = false; eu.voo = 0;
    } else if (y - eu.y > 2) { eu.voo = (eu.voo || 0) + dt; eu.ar = true; }
    eu.vx = Math.max(90, eu.vx);
    const alvo = Math.atan2(eu.vy, eu.vx) * 0.75;
    eu.ang += (alvo - eu.ang) * Math.min(1, dt * 11);
    if (jogando) {
      nevoa += Math.min(470, 175 + tempo * 5.2) * dt;
      nevoa = Math.max(nevoa, eu.x - 760);
      if (nevoa > eu.x - 14) acaba();
    }
    for (const o of ondas) o.t += dt;
    ondas = ondas.filter((o) => o.t < 0.9);
    estende(eu.x + 3200);
  };

  const acaba = () => {
    jogando = false; segurando = false; secao.classList.remove('jogando');
    const m = metros(); const novo = m > recorde;
    if (novo) { recorde = m; rec.textContent = m; try { localStorage.setItem(CHAVE, m); } catch {} }
    fim.textContent = novo ? `Novo recorde: ${m} metros` : `A raposa foi até ${m} metros`;
    jogar.querySelector('i').textContent = 'Jogar de novo';
    parado = true; jogar.focus({ preventScroll: true });
  };
  let parado = false;
  const metros = () => Math.max(0, Math.floor(eu.x / METRO));

  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const desenha = () => {
    const alt = Math.max(0, chao(eu.x) - eu.y);
    const base = Math.min(A / 470, 1.25), zoom = base / (1 + Math.max(0, alt - 120) / 420);
    camera = camera ? { z: camera.z + (zoom - camera.z) * 0.07, y: camera.y + (Math.min(20, eu.y * 0.55 + 30) - camera.y) * 0.08 } : { z: zoom, y: 0 };
    const z = camera.z, ox = L * (L < 600 ? 0.3 : 0.32), oy = A * 0.56;
    const X = (x) => (x - eu.x) * z + ox, Y = (y) => (y - camera.y) * z + oy;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, L, A);
    c.lineJoin = 'round';
    // camadas do terreno
    const pontos = [];
    for (let sx = -8; sx <= L + 8; sx += 6) pontos.push([sx, chao((sx - ox) / z + eu.x)]);
    const N = Math.ceil((A - oy + 160) / (24 * z)) + 1;
    for (let k = Math.min(N, 24); k >= 0; k--) {
      c.beginPath();
      for (const [sx, y] of pontos) c.lineTo(sx, Y(y * Math.max(0, 1 - k * 0.055) + k * 24 + k * k * 0.5));
      c.lineWidth = k === 0 ? 4 : k % 5 === 0 ? 2.2 : 1.2;
      c.strokeStyle = k === 0 ? '#fff' : `rgb(${mix([240, 196, 104], [58, 44, 16], Math.min(1, k / 13))})`;
      c.stroke();
    }
    // pousos: anéis de curva de nível
    for (const o of ondas) for (let i = 0; i < 3; i++) {
      const r = (o.t * 150 - i * 16) * z; if (r <= 0) continue;
      c.beginPath(); c.arc(X(o.x), Y(o.y), r, Math.PI, 0); c.lineWidth = o.bom ? 3 : 1.4;
      c.strokeStyle = `rgb(248 221 152 / ${(1 - o.t / 0.9) * (o.bom ? 1 : 0.5)})`; c.stroke();
    }
    // rastro: a cauda
    if (rastro.length > 2) for (let i = 1; i < rastro.length; i++) {
      const t = i / rastro.length; c.beginPath(); c.moveTo(X(rastro[i - 1][0] - 20), Y(rastro[i - 1][1] - 20)); c.lineTo(X(rastro[i][0] - 20), Y(rastro[i][1] - 20));
      c.lineWidth = 12 * t * z; c.lineCap = 'round'; c.strokeStyle = `rgb(${mix([70, 52, 16], [224, 172, 66], t)})`; c.stroke();
    }
    c.lineCap = 'butt';
    // a raposa
    c.save(); c.translate(X(eu.x), Y(eu.y)); c.rotate(eu.ang); const e = (72 * z) / 946; c.scale(-e, e); c.translate(-250, -940);
    c.lineWidth = 34; c.strokeStyle = '#000'; for (const p of laminas) c.stroke(p);
    c.fillStyle = '#fff'; for (const p of laminas) c.fill(p, 'evenodd'); c.restore();
    // a névoa
    if (jogando || parado) {
      const nx = X(nevoa);
      if (nx > -60) for (let k = 0; k < 40; k++) {
        const bx = nx - k * 13 - k * k * 0.25; if (bx < -50) break;
        c.beginPath(); c.moveTo(-60, -10);
        for (let y = -10; y <= A + 10; y += 14) c.lineTo(bx + Math.sin(y * 0.017 + tempo * 2.1 + k * 0.16) * 15 + Math.sin(y * 0.041 - tempo * 1.3) * 7, y);
        c.lineTo(-60, A + 10);
        if (k === 0) { c.fillStyle = '#e0ac42'; c.fill(); } else { c.strokeStyle = '#000'; c.lineWidth = k % 5 ? 1.2 : 2.6; c.stroke(); }
      }
    }
  };

  const laco = (agora) => {
    const dt = Math.min(0.05, (agora - (antes || agora)) / 1000); antes = agora;
    if (!parado) {
      sobra += dt; while (sobra >= PASSO && !parado) { passo(PASSO); sobra -= PASSO; }
      rastro.push([eu.x, eu.y]); if (rastro.length > 26) rastro.shift();
      if (jogando) dist.textContent = metros();
    }
    desenha();
    quadro = visivel && !document.hidden && !parado && !(calmo && !jogando) ? requestAnimationFrame(laco) : 0;
  };
  const acorda = () => { cancelAnimationFrame(quadro); antes = 0; quadro = visivel ? requestAnimationFrame(laco) : 0; };

  const comeca = () => {
    reinicia(); parado = false; jogando = true; segurando = false; fim.textContent = '';
    secao.classList.add('jogando'); canvas.focus({ preventScroll: true }); acorda();
  };
  const medir = () => { const r = canvas.getBoundingClientRect(); L = r.width; A = r.height; dpr = Math.min(2, devicePixelRatio || 1); canvas.width = L * dpr; canvas.height = A * dpr; acorda(); };

  reinicia();
  const ab = new AbortController(), o = { signal: ab.signal };
  const tecla = (e) => [' ', 'ArrowDown', 'Enter'].includes(e.key);
  jogar.addEventListener('click', comeca, o);
  canvas.addEventListener('pointerdown', (e) => { if (!jogando) return comeca(); e.preventDefault(); segurando = true; try { canvas.setPointerCapture(e.pointerId); } catch {} }, o);
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) canvas.addEventListener(n, () => { segurando = false; }, o);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault(), o);
  canvas.addEventListener('keydown', (e) => { if (!tecla(e)) return; e.preventDefault(); if (e.repeat) return; if (jogando) segurando = true; else comeca(); }, o);
  canvas.addEventListener('keyup', (e) => { if (tecla(e)) segurando = false; }, o);
  document.addEventListener('visibilitychange', () => { segurando = false; acorda(); }, o);
  const ro = new ResizeObserver(medir); ro.observe(canvas);
  const io = new IntersectionObserver(([e]) => { visivel = e.isIntersecting; acorda(); }); io.observe(canvas);
  return () => { ab.abort(); ro.disconnect(); io.disconnect(); cancelAnimationFrame(quadro); };
}
