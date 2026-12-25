// Usa o aplicativo instalado como numa loja de verdade.
// PC: cria a loja, atende outro aparelho pela rede, aguenta queda de luz. Uso: node instalado-loja.mjs pc Sistema-Disk.exe pasta-downloads
// Android: acha o PC da loja, vende com e sem ele. Uso: SERVIR="pasta-dos-dados pasta-do-postgres" node instalado-loja.mjs android
import { execFileSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { readdirSync } from 'node:fs';
import { pc, programa, PKG, espera, adb, n, ws, filho, erros, recados, ok, ligar, js, ate, texto, clicar, foto, pin, vai, tela } from './janela.mjs';
const preencher = (rotulo, v) => ate(`(() => { const c = [...document.querySelectorAll('label, .campo')].find(x => x.innerText.trim().startsWith(${JSON.stringify(rotulo)})), i = c?.querySelector('input') || (c?.htmlFor && document.getElementById(c.htmlFor)); if (!i) return false; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, ${JSON.stringify(v)}); i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
const entrar = async (nome, p) => { await ate(`/Digite seu PIN|Quem vai usar/.test(document.body.innerText)`, 60000); if (await js(`document.body.innerText.includes('Quem vai usar')`)) await clicar(nome); await texto('Digite seu PIN'); await pin(p); await ate(`!!document.querySelector('main.tela')`, 30000); };
const no = f => js(`import('./js/base.js').then(async b => { const E = b.E, s = await import('./js/sessao.js'); return (${f})(E, s); })`);
const fila = () => no('E => E.fila.length'), estoque = () => no(`E => [...E.produtos.values()].find(p => p.nome === 'Coxinha')?.estoque`);
const quando = async (t, f, ms = 30000) => { for (const fim = Date.now() + ms; Date.now() < fim; await espera(300)) if (await f().catch(() => false)) return ok(t, true); ok(t, false); };
const vender = async () => {
  await vai('vender'); await ate(`(() => { const p = [...document.querySelectorAll('.produto')].find(x => x.innerText.includes('Coxinha')); if (!p) return false; p.click(); return true; })()`); await espera(400);
  if (await js(`!!document.querySelector('.barra-carrinho')`)) await clicar('Ver venda'); await clicar('Concluir'); await espera(700);
  const t = await js('document.body.innerText'); if (t.includes('Em qual caixa')) { await clicar('Usar o caixa'); await espera(500); await clicar('Concluir'); } else if (t.includes('Conte o dinheiro')) { await js(`document.querySelector('dialog[open] input:not([type=checkbox])').focus()`); await js(`document.execCommand('insertText', false, '10000')`); await clicar('Abrir caixa'); await ate(`!document.body.innerText.includes('Conte o dinheiro')`); await clicar('Concluir'); }
  await clicar('Pix'); await espera(300); await clicar('Concluir venda'); await texto('Venda concluída'); await clicar('Nova venda');
};
let servidor;
try {
  if (process.env.REABRIR) {
    await ligar(); await entrar('Ana', '246810'); await quando('depois de atualizar, a loja está inteira', async () => (await estoque()) === 97 && (await js(`import('./js/nuvem.js').then(m => m.aoVivo())`)), 60000);
  } else if (pc) {
    const t0 = Date.now(); await ligar(); await texto('Criar a loja', 90000); ok(`PC prepara o banco e pede só o nome da loja (${((Date.now() - t0) / 1000).toFixed(1)} s)`, true); await foto('l1-criar');
    await preencher('Nome da loja', 'Adega do João'); await preencher('Seu nome', 'Ana'); await preencher('PIN de 6', '246810'); await preencher('Repita', '246810'); await clicar('Criar loja'); await texto('Guarde este código', 30000); await foto('l2-codigo'); await clicar('Já guardei'); await entrar('Ana', '246810'); ok('loja criada', true);
    await no(`(E, s) => s.gravar('produto_salvar', { nome: 'Coxinha', preco: 7, custo: 2, estoque_inicial: 100, favorito: true }).then(() => s.sincronizar())`); await vender(); await quando('venda guardada no banco deste PC', async () => (await estoque()) === 99 && !(await fila()));
    // outro aparelho, pela rede de verdade
    const { procurar, Cliente } = createRequire(import.meta.url)('../apps/pc/rede.js'), l = await procurar(4000); console.log('     ', JSON.stringify(l)); ok('a loja aparece na rede', l.length === 1 && l[0].nome === 'Adega do João');
    const c = new Cliente(null, () => {}); c.apontar(l[0]); const rpc = async (f, x) => { const r = await c.pedir(f, x, 15000); if (r.status !== 200) throw new Error(f + ' ' + r.status + ' ' + r.texto); return JSON.parse(r.texto); };
    const a = await rpc('pdv_conectar_pin', { p_pin: '246810', p_aparelho: 'Celular' }), p = await rpc('pdv_perfis', { p_aparelho: a.token }); ok('outro aparelho entra com o PIN do Admin', p.loja.nome === 'Adega do João' && p.usuarios.length === 1);
    const s = await rpc('pdv_entrar', { p_aparelho: a.token, p_usuario: p.usuarios[0].id, p_pin: '246810' }), x = await rpc('pdv_sincronizar', { p_token: s.token, p_desde: 0 }); await rpc('pdv_gravar', { p_token: s.token, p_op: crypto.randomUUID(), p_tipo: 'produto_salvar', p_dados: { ...x.produtos[0], nome: 'Coxinha', preco: 8 } }).catch(e => console.log('     ', e.message)); await quando('mudança feita no outro aparelho aparece neste PC', () => no(`E => [...E.produtos.values()][0].preco === 8`), 8000);
    const outro = { ...l[0], digital: '0'.repeat(64) }, falso = new Cliente(null, () => {}); falso.apontar(outro); ok('PC com outra identidade é recusado', (await falso.pedir('pdv_situacao', {}, 4000)).status === 0);
    const dois = new Cliente(null, () => {}); dois.apontar({ ...l[0], ip: '10.255.255.1', ips: ['10.255.255.1', l[0].ip] }); ok('PC com dois endereços: se um não serve, usa o outro', (await dois.pedir('pdv_situacao', {}, 15000)).status === 200 && dois.d.ip !== '10.255.255.1');
    // como puxar da tomada: mata o programa e o banco
    await vender(); await quando('segunda venda guardada', async () => !(await fila())); ws.close(); if (process.platform === 'win32') for (const i of [process.env.EXE || 'Sistema-Disk.exe', 'postgres.exe']) try { execFileSync('taskkill', ['/F', '/IM', i], { stdio: 'ignore' }); } catch { /* já caiu junto */ } else { filho.kill('SIGKILL'); execFileSync('pkill', ['-9', '-f', process.env.TAMPINHA_DADOS + '/loja/banco']); } await espera(2500);
    await ligar(); await entrar('Ana', '246810'); await quando('depois da queda, tudo no lugar', async () => (await estoque()) === 98 && !(await fila()) && (await js(`import('./js/nuvem.js').then(m => m.aoVivo())`)), 60000);
    // fechado à força pelo Gerenciador de Tarefas: o banco sobra ligado sozinho
    ws.close(); if (process.platform === 'win32') execFileSync('taskkill', ['/F', '/IM', process.env.EXE || 'Sistema-Disk.exe'], { stdio: 'ignore' }); else filho.kill('SIGKILL'); await espera(2000);
    await ligar(); await entrar('Ana', '246810'); await vender(); await quando('banco que sobrou ligado é reaproveitado sem perder nada', async () => (await estoque()) === 97 && !(await fila()), 60000);
    await vai('ajustes'); await clicar('Cópia de segurança'); await texto('Neste PC'); await foto('l3-copia'); console.log('     ', await js(`TampinhaApp.loja.estado().then(JSON.stringify)`)); ok('Windows deixa os celulares falarem com o PC', await js(`TampinhaApp.loja.estado().then(e => e.liberado)`));
  } else {
    const liga = async () => { servidor = spawn('node', ['pdv/testes/servir.cjs', ...process.env.SERVIR.split(' ')], { stdio: ['ignore', 'pipe', 'inherit'], detached: true }); await new Promise((r, e) => { servidor.stdout.on('data', d => String(d).includes('PRONTO') && r()); servidor.on('exit', c => e(new Error('servidor saiu ' + c))); }); };
    const noPc = async () => Number(await (await fetch('http://127.0.0.1:54399')).text());
    const t0 = Date.now(); await ligar(); await texto('Não achei o PC da loja', 40000); ok('sem o PC, explica o que fazer', true); await foto('l1-nada'); await liga(); await clicar('Procurar de novo'); await texto('Achei a loja Adega do Teste', 20000); ok('celular acha o PC da loja sozinho', true); await foto('l2-achou');
    for (let i = 1; ; i++) { // se a rede engasgar, a pessoa toca de novo
      await preencher('PIN do Admin', '246810'); await no(`E => (window.avisos = [], window.olho = setInterval(() => E.avisos.forEach(a => window.avisos.includes(a.texto) || window.avisos.push(a.texto)), 200), 1)`); await clicar('Continuar');
      if (await ate(`/Digite seu PIN|Quem vai usar/.test(document.body.innerText) || (window.avisos.length && !document.body.innerText.includes('Entrando'))`, 40000) && !(await js('window.avisos.length'))) break;
      console.log('      tentativa', i, await js('JSON.stringify(window.avisos)'), adb('shell', "logcat -d -s Tampinha:I | tail -8")); if (i > 2) break; await espera(3000);
    }
    await entrar('Ana', '246810'); ok('entra só com o PIN do Admin', true); await vender(); await quando('venda do celular chega ao PC', async () => (await noPc()) === 99); await foto('l3-vendeu');
    ok('avisos ao vivo', await js(`import('./js/nuvem.js').then(m => m.aoVivo())`)); await quando('cópia trancada fica no celular', async () => /Sistema-Disk copia Adega do Teste .*\.sistemadisk/.test(adb('shell', 'ls -l /sdcard/Download')), 40000); console.log('     ', adb('shell', 'ls -l /sdcard/Download').trim().split('\n').at(-1));
    execFileSync('bash', ['-c', `kill -9 ${servidor.pid}; pkill -9 -x postgres || true`]); await espera(1500); await vender(); ok('sem o PC, continua vendendo', (await fila()) >= 1); adb('shell', 'am', 'force-stop', PKG); ws.close(); await espera(1500); await ligar(); await entrar('Ana', '246810'); await ate(`import('./js/base.js').then(b => !b.E.online)`, 30000); ok('fechado e aberto sem o PC: a venda continua guardada', (await fila()) >= 1); await foto('l4-sem-pc');
    await liga(); await quando('PC voltou: a venda parada chega sozinha', async () => (await noPc()) === 98 && !(await fila()), 60000); ok('sem sair do aplicativo', await tela(/Principal/)); await foto('l5-fim');
  }
  ok('nenhum erro na página: ' + erros.join(' | '), !erros.length); console.log(`Loja no aplicativo instalado (${pc ? 'pc' : 'android'}): ${n} verificações OK`);
} catch (e) {
  console.log('FALHOU', e.message, erros.join(' | ')); process.exitCode = 1; await foto('falha').catch(() => {}); console.log('RECADOS', recados.slice(-12).join('\n  ')); console.log('PÁGINA', await js('document.body.innerText.slice(0, 500)').catch(x => x.message));
  if (!pc) console.log(adb('shell', "logcat -d | grep -iE 'chromium|tampinha|AndroidRuntime|ANR in' | tail -40"));
}
try { ws?.close(); if (servidor) execFileSync('bash', ['-c', `kill -9 ${servidor.pid}; pkill -9 -x postgres || true`]); } catch { /* já fechou */ }
setTimeout(() => process.exit(), 1500);
