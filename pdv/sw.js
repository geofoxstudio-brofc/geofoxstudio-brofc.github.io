// Deixa o aplicativo abrir sem internet. A versão é trocada por ferramentas/versao.mjs.
const VERSAO = '9403283065';
const ARQUIVOS = ["./","config.js","estilo.css","icones/icone-180.png","icones/icone-192.png","icones/icone-512.png","icones/icone-mascara.png","js/app.js","js/banco.js","js/base.js","js/carrinho.js","js/icones.js","js/nuvem.js","js/planilha.js","js/recibo.js","js/sessao.js","js/telas/ajustes.js","js/telas/caixa.js","js/telas/clientes.js","js/telas/contas.js","js/telas/dispositivos.js","js/telas/entrada.js","js/telas/estoque.js","js/telas/historico.js","js/telas/inicio.js","js/telas/produtos.js","js/telas/relatorios.js","js/telas/vender.js","js/ui.js","manifest.webmanifest","vendor/archivo.woff2","vendor/leitor.js","vendor/leitor.wasm","vendor/preact.js","vendor/qr.js"];
const NOME = 'tampinha-' + VERSAO;
self.addEventListener('install', e => e.waitUntil(caches.open(NOME).then(c => c.addAll(ARQUIVOS.map(a => new Request(a, { cache: 'reload' }))))));
self.addEventListener('message', e => { if (e.data === 'assumir') self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(n => n.startsWith('tampinha-') && n !== NOME && n !== 'tampinha-extra').map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  const chave = e.request.mode === 'navigate' ? './' : e.request;
  e.respondWith((async () => {
    const g = await caches.match(chave, { ignoreSearch: true });
    if (g) return g;
    const r = await fetch(e.request);
    // Arquivos grandes da demonstração ficam guardados depois do primeiro uso.
    if (r.ok && /vendor\/pglite/.test(u.pathname)) (await caches.open('tampinha-extra')).put(e.request, r.clone());
    return r;
  })());
});
