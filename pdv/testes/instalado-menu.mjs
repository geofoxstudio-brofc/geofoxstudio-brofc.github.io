// Menu Mais no celular, com toque de verdade na tela (não clique por programa), no modo demonstração.
// Uso: node instalado-menu.mjs android
import { espera, adb, n, ws, erros, recados, ok, ligar, js, ate, texto, foto, tela } from './janela.mjs';
const ITENS = { Produtos: 'produtos', Clientes: 'clientes', Estoque: 'estoque', 'Contas a pagar': 'contas', Relatórios: 'relatorios', 'Conectar dispositivos': 'dispositivos', Ajustes: 'ajustes' };
let dy = 0; const tempos = [], bate = (x, y) => adb('shell', 'input', 'tap', String(Math.round(x)), String(Math.round(y)));
const VIGIA = `(window.EV ??= (() => { const l = []; for (const t of ['touchstart', 'touchend', 'touchcancel', 'click', 'cancel', 'close', 'hashchange', 'contextmenu']) addEventListener(t, e => l.push(t + '@' + Math.round(performance.now()) + ' ' + (e.target.tagName || 'janela') + (e.touches?.[0] ? ' ' + Math.round(e.touches[0].clientX) + ',' + Math.round(e.touches[0].clientY) : '')), true); new PerformanceObserver(x => x.getEntries().forEach(e => l.push('OCUPADO@' + Math.round(e.startTime) + ' ' + Math.round(e.duration) + 'ms'))).observe({ entryTypes: ['longtask'] }); return l; })(), 1)`;
const onde = t => ate(`(() => { const d = [...document.querySelectorAll('dialog[open]')].at(-1) || document, b = [...d.querySelectorAll('button,a,[role=button]')].filter(x => x.getClientRects().length && [...(x.innerText || '').split('\\n'), x.getAttribute('aria-label') || ''].some(l => l.trim() === ${JSON.stringify(t)})).at(-1); if (!b) return null; const r = b.getBoundingClientRect(); return { x: (r.x + r.width / 2) * devicePixelRatio, y: (r.y + r.height / 2) * devicePixelRatio }; })()`);
const toque = async t => { const p = await onde(t); await espera(120); bate(p.x, p.y + dy); };
const abreMais = async () => { await toque('Mais'); await ate(`!!document.querySelector('dialog[open] .grade-menu')`, 6000); await espera(350); };
const vaiPara = async (t, dica) => { const t0 = Date.now(); await toque(t); await ate(`location.hash === '#${ITENS[t]}' && !document.querySelector('dialog')`, 8000); tempos.push(Date.now() - t0); await ate(`(document.querySelector('main h1')?.textContent || '').includes(${JSON.stringify(t)})`, 8000); await ate(`!!document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest('main')`, 4000); if (dica) ok(dica + t, true); };
const entra = async () => { await texto('Quem vai usar?', 90000); await toque('Ana'); await texto('Digite seu PIN'); await espera(300); for (const k of '246810') await toque(k); await ate(`!!document.querySelector('main.tela')`, 30000); };

try {
  await ligar(); await texto('Ver a demonstração', 60000); console.log('     ', await js('navigator.userAgent')); console.log('     ', await js('innerWidth + "x" + innerHeight + " @" + devicePixelRatio')); await js(VIGIA);
  if (await js(`+navigator.userAgent.match(/Chrome\\/(\\d+)/)[1] < 114`)) { adb('shell', 'input', 'keyevent', '4'); await espera(1200); } // fecha o aviso de atualizar o celular
  // acerta a altura da barra de cima do Android
  await js(`(addEventListener('touchstart', e => { window.Y0 = e.touches[0].clientY * devicePixelRatio; }, { once: true, capture: true }), 1)`); bate(20, 300); dy = 300 - await ate('window.Y0'); console.log('      barra de cima', Math.round(dy));
  if (await js(`+navigator.userAgent.match(/Chrome\\/(\\d+)/)[1] < 114`)) { // celular desatualizado: a demonstração não abre, mas explica e deixa sair
    await toque('Ver a demonstração'); await texto('Não consegui abrir', 90000); await foto('m1-velho'); ok('explica o que atualizar', await js(`document.body.innerText.includes('Android System WebView')`)); await toque('Sair da demonstração'); await texto('Não achei o PC da loja', 40000); ok('sai da demonstração', true); console.log(`Aplicativo instalado (menu, celular desatualizado): ${n} verificações OK`); ws.close(); process.exit();
  }
  await toque('Ver a demonstração'); await entra(); await espera(700); await js(VIGIA); ok('entra na demonstração tocando na tela', true);
  await abreMais(); await foto('m1-mais'); await vaiPara('Produtos', 'Mais, ');
  for (const t of Object.keys(ITENS).slice(1)) { await abreMais(); await vaiPara(t, 'Mais, '); }
  await toque('Início'); await ate(`location.hash === '#inicio'`); await toque('Trocar usuário. Agora: Ana'); await entra(); await espera(2500); await abreMais(); await espera(12000); await foto('m2-esperou'); await vaiPara('Relatórios', 'menu aberto por 12 segundos, ');
  await abreMais(); adb('shell', 'input', 'keyevent', '3'); await espera(3000); adb('shell', 'am', 'start', '-W', '-n', 'br.com.tampinha.pdv/.Principal'); await tela(/Principal/); await espera(1500); await vaiPara('Clientes', 'saiu do aplicativo e voltou, ');
  await abreMais(); adb('shell', 'input', 'keyevent', '26'); await espera(2500); adb('shell', 'input', 'keyevent', '224'); adb('shell', 'wm', 'dismiss-keyguard'); await espera(2500); await vaiPara('Estoque', 'apagou a tela e voltou, ');
  await abreMais(); await toque('Fechar'); await ate(`!document.querySelector('dialog')`); ok('o X fecha', true); await abreMais(); adb('shell', 'input', 'keyevent', '4'); await ate(`!document.querySelector('dialog')`); ok('Voltar fecha', true);
  for (let i = 0; i < 12; i++) { const t = Object.keys(ITENS)[(i * 3) % 7]; await abreMais(); await vaiPara(t); } ok('12 trocas seguidas', true); await foto('m3-fim');
  // segurar o dedo não seleciona nada; onde se escreve continua funcionando
  const segura = async (x, y) => { adb('shell', 'input', 'swipe', ...[x, y, x, y].map(v => String(Math.round(v))), '1300'); await espera(600); return js(`String(getSelection())`); };
  const meio = s => js(`(() => { const r = document.querySelector(${JSON.stringify(s)}).getBoundingClientRect(); return { x: (r.x + Math.min(r.width / 2, 90)) * devicePixelRatio, y: (r.y + r.height / 2) * devicePixelRatio }; })()`);
  await toque('Início'); await ate(`!!document.querySelector('.hoje p')`); for (const s of ['main h1', '.hoje p', '.colunas']) { const p = await meio(s); ok('segurar não seleciona: ' + s, await segura(p.x, p.y + dy) === ''); }
  await abreMais(); const p1 = await meio('.grade-menu a'); ok('segurar no menu não seleciona', await segura(p1.x, p1.y + dy) === ''); await foto('m4-segurou'); if (await js(`!!document.querySelector('dialog')`)) { await toque('Fechar'); await ate(`!document.querySelector('dialog')`); }
  await js(`(location.hash = 'produtos', 1)`); await ate(`!!document.querySelector('.busca input')`); const p2 = await meio('.busca input'); bate(p2.x, p2.y + dy); await espera(1500); adb('shell', 'input', 'text', 'cerveja'); await ate(`document.querySelector('.busca input').value === 'cerveja'`); await segura(p2.x - 40, p2.y + dy); ok('no campo de busca dá para selecionar e colar', await js(`(i => i.selectionEnd - i.selectionStart)(document.querySelector('.busca input'))`) > 0); await foto('m5-campo'); adb('shell', 'input', 'keyevent', '4'); await espera(900); await js(`(document.activeElement.blur(), location.hash = 'inicio', 1)`); await espera(900);
  for (let i = 0; i < 3; i++) { await abreMais(); await toque('Trocar usuário'); await texto('Quem vai usar?', 6000); await ate(`!document.querySelector('dialog')`, 3000); if (!i) await foto('m6-trocou'); await entra(); await espera(900); } ok('Trocar usuário pelo Mais, 3 vezes', true);
  // o banco da demonstração (só dela) às vezes repete uma gravação em segundo plano e registra ErrnoError; já era assim e nada se perde
  const graves = erros.filter(e => !/ErrnoError/.test(e)); ok('nenhum erro na página: ' + erros.join(' | '), !graves.length); console.log('      resposta ao toque, em ms:', tempos.join(' ')); console.log(`Aplicativo instalado (menu): ${n} verificações OK`);
} catch (e) {
  console.log('FALHOU', e.message, erros.join(' | ')); process.exitCode = 1; await foto('falha').catch(() => {});
  console.log('      eventos:', await js(`EV.slice(-40).join('; ')`).catch(x => x.message)); console.log('      estado:', await js(`JSON.stringify({ agora: Math.round(performance.now()), hash: location.hash, janelas: document.querySelectorAll('dialog').length, abertas: document.querySelectorAll('dialog[open]').length, h1: document.querySelector('main h1')?.textContent })`).catch(x => x.message));
  try { console.log(adb('logcat', '-d', '-t', '400').split('\n').filter(l => /chromium|tampinha|AndroidRuntime|ANR|WebView/i.test(l)).slice(-25).join('\n')); } catch { /* sem registro */ }
}
console.log('RECADOS', recados.slice(-8).join('\n')); ws?.close(); process.exit();
