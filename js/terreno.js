// Terreno: curvas de nível vivas, desenhadas na placa de vídeo.
// Modo "raposa": as curvas nascem do contorno da logo. Modo "mapa": só relevo.
// Um único canvas é reaproveitado entre as páginas.
import { SDF, LADO } from './silhueta.js';

const VERT = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uTam;      // tela em px do canvas
uniform vec3 uRaposa;   // centro (px) e altura (px)
uniform vec4 uCalmo;    // retangulo de texto (centro, meia medida): ali o relevo quase some
uniform vec3 uToque;    // posicao (px) e forca
uniform float uTempo, uFoco, uOnda, uPx;
uniform vec4 uPerto, uLonge;
uniform sampler2D uSdf;
out vec4 cor;

vec3 perm(vec3 x){ return mod((x*34.+1.)*x, 289.); }
float ruido(vec2 v){
  const vec4 C = vec4(.211324865405187, .366025403784439, -.577350269189626, .024390243902439);
  vec2 i = floor(v + dot(v, C.yy)), x0 = v - i + dot(i, C.xx);
  vec2 i1 = x0.x > x0.y ? vec2(1., 0.) : vec2(0., 1.);
  vec4 x12 = x0.xyxy + C.xxzz; x12.xy -= i1; i = mod(i, 289.);
  vec3 q = perm(perm(i.y + vec3(0., i1.y, 1.)) + i.x + vec3(0., i1.x, 1.));
  vec3 m = max(.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.); m *= m; m *= m;
  vec3 x = 2.*fract(q*C.www) - 1., h = abs(x) - .5, a0 = x - floor(x + .5);
  m *= 1.79284291400159 - .85373472095314*(a0*a0 + h*h);
  vec3 g; g.x = a0.x*x0.x + h.x*x0.y; g.yz = a0.yz*x12.xz + h.yz*x12.yw;
  return 130.*dot(m, g);
}
// leitura bicubica da distancia: curvas lisas a partir de uma grade pequena
float distancia(vec2 p){
  vec2 q = clamp(p, -.96, .96), t = (q*.5 + .5)*${LADO}. - .5, f = fract(t); t -= f;
  vec2 w0 = (1.-f)*(1.-f)*(1.-f)/6., w1 = (4. - 6.*f*f + 3.*f*f*f)/6., w3 = f*f*f/6., w2 = 1. - w0 - w1 - w3;
  vec2 g0 = w0 + w1, g1 = w2 + w3;
  vec2 a = (t - .5 + w1/g0)/${LADO}., b = (t + 1.5 + w3/g1)/${LADO}.;
  float d = (texture(uSdf, vec2(a.x,a.y)).r*g0.x + texture(uSdf, vec2(b.x,a.y)).r*g1.x)*g0.y
          + (texture(uSdf, vec2(a.x,b.y)).r*g0.x + texture(uSdf, vec2(b.x,b.y)).r*g1.x)*g1.y;
  return d + length(p - q);
}
void main(){
  vec2 px = vec2(gl_FragCoord.x, uTam.y - gl_FragCoord.y);
  vec2 p = (px - uRaposa.xy)/uRaposa.z;
  float d = uFoco > 0. ? distancia(p) : length(p*vec2(.7, 1.));
  float n = ruido(p*.85 + vec2(3.1, uTempo*.018))*.7 + ruido(p*1.9 - vec2(uTempo*.014, 7.))*.3;
  float f = uFoco > 0. ? 10.5*log(1. + 3.4*max(d, 0.)) + n*2.7*smoothstep(.02, .75, d) : n*6.5 + p.y*1.2;
  f -= uTempo*.16;
  vec2 m = (px - uToque.xy)/uRaposa.z;
  f -= uToque.z*2.4*exp(-dot(m, m)*13.);
  float w = fwidth(f), k = floor(f + .5), l = abs(f - k)/w;
  float mestra = step(mod(k, 5.), .5);
  float meia = uPx*mix(.55, 1.15, mestra);
  float linha = (1. - smoothstep(meia - .5, meia + .7, l))*(1. - smoothstep(.32, .6, w));
  float some = smoothstep(0., 1.05, d);
  vec4 c = mix(uPerto, uLonge, uFoco > 0. ? some : .45 + .4*n);
  float a = c.a*linha*mix(.62, 1., mestra);
  float frente = uOnda - d;
  a = a*smoothstep(0., .1, frente) + linha*.8*exp(-frente*frente*60.);
  if (uFoco > 0.) a *= smoothstep(.006, .02, d);
  vec2 b = max(abs(px - uCalmo.xy) - uCalmo.zw, 0.);
  a *= mix(.05, 1., smoothstep(0., 46.*uPx, length(b)));
  cor = vec4(c.rgb*a, a);
}`;

const CORES = {
  noite: [[0.973, 0.8, 0.5, 1], [0.5, 0.375, 0.12, 0.75]],
  ouro: [[0, 0, 0, 0.8], [0.22, 0.14, 0, 0.5]],
  papel: [[0.62, 0.43, 0.06, 1], [0.8, 0.69, 0.45, 0.7]],
};

let gl, canvas, u, atual = null, quadro = 0, escala = 1, ultimo = 0, medidas = [];
const calmo = matchMedia('(prefers-reduced-motion: reduce)');

function iniciar() {
  canvas = document.createElement('canvas');
  gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
  if (!gl) return false;
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); cancelAnimationFrame(quadro); });
  canvas.addEventListener('webglcontextrestored', () => { preparar(); acordar(); });
  return preparar();
}

function preparar() {
  const prog = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const sh = gl.createShader(t);
    gl.shaderSource(sh, s); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(sh)); return false; }
    gl.attachShader(prog, sh);
  }
  gl.linkProgram(prog); gl.useProgram(prog);
  u = new Proxy({}, { get: (o, n) => (o[n] ??= gl.getUniformLocation(prog, n)) });
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, 'p');
  gl.vertexAttribPointer(gl.getAttribLocation(prog, 'p'), 2, gl.FLOAT, false, 0, 0);
  const b = Uint8Array.from(atob(SDF), (c) => c.charCodeAt(0));
  const d = Float32Array.from(new Uint16Array(b.buffer), (v) => (v / 65535) * 1.5 - 0.25);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, LADO, LADO, 0, gl.RED, gl.FLOAT, d);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  return true;
}

function medir() {
  if (!atual) return;
  const r = atual.el.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2) * escala;
  canvas.width = Math.max(1, Math.round(r.width * dpr));
  canvas.height = Math.max(1, Math.round(r.height * dpr));
  atual.dpr = dpr;
}

// a cada quadro: a raposa e o texto podem mudar de lugar (fonte que carrega, tela que gira)
function mirar() {
  const { el, raposa, texto, dpr } = atual, r = el.getBoundingClientRect();
  if (raposa) {
    const f = raposa.getBoundingClientRect();
    atual.alvo = [(f.left - r.left + f.width / 2) * dpr, (f.top - r.top + f.height / 2) * dpr, f.height * dpr];
  } else atual.alvo = [canvas.width * 0.62, canvas.height * 0.4, Math.max(r.height * 1.1, Math.min(r.width * 0.6, 760)) * dpr];
  const p = texto?.getBoundingClientRect();
  atual.calmo = p ? [(p.left - r.left + p.width / 2) * dpr, (p.top - r.top + p.height / 2) * dpr, (p.width / 2) * dpr, (p.height / 2) * dpr] : [-1e4, -1e4, 0, 0];
}

function desenhar(agora) {
  const a = atual;
  if (!a) return;
  const dt = Math.min(50, agora - (ultimo || agora)); ultimo = agora;
  a.tempo += dt / 1000;
  a.onda += (a.ondaFim - a.onda) * (1 - Math.exp(-dt / 900));
  const t = a.toque; t.x += (t.ax - t.x) * 0.12; t.y += (t.ay - t.y) * 0.12; t.z += (t.az - t.z) * 0.06;
  mirar();
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.uniform2f(u.uTam, canvas.width, canvas.height);
  gl.uniform3f(u.uRaposa, ...a.alvo);
  gl.uniform4f(u.uCalmo, ...a.calmo);
  gl.uniform3f(u.uToque, t.x * a.dpr, t.y * a.dpr, t.z);
  gl.uniform1f(u.uTempo, a.tempo); gl.uniform1f(u.uFoco, a.raposa ? 1 : 0);
  gl.uniform1f(u.uOnda, a.onda); gl.uniform1f(u.uPx, Math.max(0.9, a.dpr));
  gl.uniform4f(u.uPerto, ...a.cores[0]); gl.uniform4f(u.uLonge, ...a.cores[1]);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  // se o aparelho não acompanha, baixa a resolução aos poucos
  if (dt && !calmo.matches) {
    medidas.push(dt);
    if (medidas.length === 45) {
      const media = medidas.reduce((x, y) => x + y) / 45; medidas = [];
      if (media > 26 && escala > 0.45) { escala *= 0.78; medir(); }
    }
  }
  quadro = calmo.matches && a.onda > a.ondaFim - 0.02 ? 0 : requestAnimationFrame(desenhar);
}

function acordar() {
  cancelAnimationFrame(quadro); quadro = 0; ultimo = 0; medidas = [];
  if (atual?.visivel && !document.hidden) quadro = requestAnimationFrame(desenhar);
}
document.addEventListener('visibilitychange', acordar);

/** Liga o terreno dentro de `el`. Devolve uma função que desliga. */
export function terreno(el, { espera = 0 } = {}) {
  if (gl === undefined && !iniciar()) gl = null;
  if (!gl) return () => {};
  const secao = el.parentElement;
  const raposa = el.dataset.terreno === 'raposa' ? secao.querySelector('.abertura-raposa') : null;
  const aqui = (atual = {
    el, raposa, texto: secao.querySelector('p'), cores: CORES[el.dataset.cores] ?? CORES.noite, tempo: Math.random() * 40, visivel: false,
    onda: calmo.matches ? 6 : -0.2, ondaFim: calmo.matches ? 6 : -0.2,
    toque: { x: 0, y: 0, z: 0, ax: 0, ay: 0, az: 0 }, alvo: [1, 1, 1], dpr: 1,
  });
  el.append(canvas); medir();
  const solta = setTimeout(() => { aqui.ondaFim = 4; }, calmo.matches ? 0 : espera);
  const ro = new ResizeObserver(() => { medir(); acordar(); }); ro.observe(el);
  document.fonts?.ready.then(() => { if (atual === aqui) acordar(); });
  const io = new IntersectionObserver(([e]) => { aqui.visivel = e.isIntersecting; acordar(); }); io.observe(el);
  const ab = new AbortController(), o = { signal: ab.signal, passive: true };
  const mover = (e) => {
    const r = el.getBoundingClientRect(), t = aqui.toque;
    t.ax = e.clientX - r.left; t.ay = e.clientY - r.top;
    if (t.z < 0.02) { t.x = t.ax; t.y = t.ay; }
    t.az = 1;
  };
  secao.addEventListener('pointermove', mover, o); secao.addEventListener('pointerdown', mover, o);
  for (const n of ['pointerleave', 'pointercancel']) secao.addEventListener(n, () => { aqui.toque.az = 0; }, o);
  secao.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') aqui.toque.az = 0; }, o);
  return () => { clearTimeout(solta); ro.disconnect(); io.disconnect(); ab.abort(); if (atual === aqui) { atual = null; cancelAnimationFrame(quadro); } };
}
