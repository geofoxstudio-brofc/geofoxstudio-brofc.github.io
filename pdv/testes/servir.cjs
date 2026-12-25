// Liga só o servidor da loja (sem a janela), já com uma loja de teste. O estoque aparece em http://127.0.0.1:54399
// Uso: NODE_PATH=pasta/node_modules node servir.cjs pasta-dos-dados pasta-do-postgres
const { Loja } = require('../apps/pc/servidor.js'), path = require('node:path'), http = require('node:http'), { randomUUID } = require('node:crypto');
(async () => {
  const [, , pasta, pg] = process.argv, l = await new Loja({ pasta, pg, sql: path.join(__dirname, '../sql/instalar.sql'), copias: path.join(pasta, 'copias'), diga: m => console.error('[loja]', m) }).ligar();
  const rpc = async (fn, c) => { const r = await l.chamar(fn, c); if (r.status !== 200) throw new Error(r.texto); return JSON.parse(r.texto); };
  if (!l.instalada) {
    const a = await rpc('pdv_instalar', { p_codigo: await l.codigoInstalar(), p_loja: 'Adega do Teste', p_nome: 'Ana', p_pin: '246810', p_aparelho: 'PC da loja' }), s = await rpc('pdv_entrar', { p_aparelho: a.token, p_usuario: a.usuario_id, p_pin: '246810' });
    const g = (t, d) => rpc('pdv_gravar', { p_token: s.token, p_op: randomUUID(), p_tipo: t, p_dados: d });
    await g('usuario_salvar', { nome: 'Bruno', papel: 'vendedor', pin: '1357' }); await g('produto_salvar', { nome: 'Coxinha', preco: 7, custo: 2, estoque_inicial: 100, favorito: true });
  }
  http.createServer(async (q, r) => r.end(String((await l.dono`select estoque from pdv.produtos where nome = 'Coxinha'`)[0].estoque))).listen(54399, '127.0.0.1');
  console.log('PRONTO', JSON.stringify(l.endereco()));
})().catch(e => { console.error(e); process.exit(1); });
