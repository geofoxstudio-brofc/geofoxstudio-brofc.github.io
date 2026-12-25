// Rode antes de publicar: node ferramentas/versao.mjs
// Lista os arquivos do aplicativo no sw.js e cria uma versão nova quando algo mudou.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const raiz = fileURLToPath(new URL('..', import.meta.url)), andar = d => readdirSync(raiz + d, { withFileTypes: true }).flatMap(f => (f.isDirectory() ? andar(d + f.name + '/') : [d + f.name]));
const arqs = ['index.html', 'estilo.css', 'config.js', 'manifest.webmanifest', ...andar('js/').filter(f => !f.endsWith('demo.js')), ...andar('icones/'), ...andar('vendor/').filter(f => !f.includes('pglite'))].sort();
const h = createHash('sha256'); arqs.forEach(f => h.update(f).update(readFileSync(raiz + f)));
const v = h.digest('hex').slice(0, 10), sw = readFileSync(raiz + 'sw.js', 'utf8').replace(/VERSAO = '.*?'/, `VERSAO = '${v}'`).replace(/ARQUIVOS = \[.*?\]/s, `ARQUIVOS = ${JSON.stringify(['./', ...arqs.filter(f => f !== 'index.html')])}`);
writeFileSync(raiz + 'sw.js', sw); console.log(`Versão ${v}, ${arqs.length} arquivos`);
