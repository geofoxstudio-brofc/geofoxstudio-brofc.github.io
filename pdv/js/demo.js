// Demonstração: o MESMO banco (instalar.sql) rodando dentro do navegador, com dados inventados.
import { E, uuid } from './base.js';
let bd;
const abrir = () => (bd ??= (async () => {
  const [{ PGlite }, { pgcrypto }] = await Promise.all([import('../vendor/pglite/index.js'), import('../vendor/pglite/contrib/pgcrypto.js')]);
  return PGlite.create('idb://tampinha-demo-bd', { extensions: { pgcrypto }, relaxedDurability: true });
})());
export async function rpc(fn, corpo) {
  const b = await abrir(), ks = Object.keys(corpo).filter(k => corpo[k] !== undefined);
  try { return (await b.query(`select public.${fn}(${ks.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`, ks.map(k => corpo[k]))).rows[0].r; }
  catch (e) { const { Recusado } = await import('./nuvem.js'); throw new Recusado(e.message, e.code); }
}
export async function preparar() {
  const b = await abrir(), pronto = (await b.query("select to_regclass('pdv.loja') is not null as t")).rows[0].t;
  const texto = await (await fetch(new URL('../sql/instalar.sql', import.meta.url))).text(), marca = 'demo ' + [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto)))].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 32);
  const sql = async () => { const r = (await b.exec(texto)).at(-1).rows[0].resultado; await b.exec(`comment on schema pdv is '${marca}'`); return r; };
  if (pronto && (await b.query('select 1 from pdv.loja')).rows.length) { // demonstração de uma versão anterior: atualiza o banco e mantém o que foi feito nela
    if ((await b.query("select obj_description(to_regnamespace('pdv')::oid, 'pg_namespace') m")).rows[0].m === marca) return;
    const antiga = !(await b.query("select 1 from information_schema.columns where table_schema = 'pdv' and table_name = 'usuarios' and column_name = 'sem_pin'")).rows.length;
    await sql(); if (antiga) await b.exec("update pdv.usuarios set sem_pin = true, pin_hash = null where nome = 'Bruno' and papel = 'vendedor'");
    return;
  }
  const codigo = (await sql()).split(': ')[1], { guardar } = await import('./banco.js'), { assinar } = await import('./sessao.js');
  const a = await rpc('pdv_instalar', { p_codigo: codigo, p_loja: 'Adega Exemplo', p_nome: 'Ana', p_pin: '246810', p_aparelho: 'Este aparelho' });
  await guardar('aparelho', { token: a.token, id: a.id, numero: a.numero, nome: a.nome });
  const s = await rpc('pdv_entrar', { p_aparelho: a.token, p_usuario: a.usuario_id, p_pin: '246810' }), g = (t, d) => rpc('pdv_gravar', { p_token: s.token, p_op: uuid(), p_tipo: t, p_dados: d });
  const bruno = (await g('usuario_salvar', { nome: 'Bruno', papel: 'vendedor', sem_pin: true, cor: '#C2311E' })).id;
  await g('loja_salvar', { nome: 'Adega Exemplo', config: { taxa_entrega: 8, limite_fiado: 100 } });
  const cat = {}; for (const [n, c] of [['Cervejas', '#D97A00'], ['Refrigerantes', '#C2311E'], ['Destilados', '#6B4B2A'], ['Doses', '#7A3E9D'], ['Salgados', '#7D7F00'], ['Doces', '#B3446C'], ['Outros', '#4B5A63']]) cat[n] = (await g('categoria_salvar', { nome: n, cor: c })).id;
  const P = {}, p = async (nome, c, preco, custo, est, min, mais = {}) => { P[nome] = { preco, id: (await g('produto_salvar', { nome, categoria_id: cat[c], preco, custo, estoque_inicial: est, estoque_min: min, ...mais })).id }; };
  await p('Cerveja pilsen lata 350 ml', 'Cervejas', 5, 3.1, 180, 48, { codigo: '7890000000017', favorito: true }); await p('Cerveja puro malte long neck', 'Cervejas', 9, 5.4, 72, 24, { codigo: '7890000000024', favorito: true }); await p('Cerveja litrão 1 L', 'Cervejas', 12, 7.8, 30, 12, { codigo: '7890000000031' });
  await p('Fardo pilsen 12 latas', 'Cervejas', 54, 0, 0, 0, { tipo: 'fardo', base_id: P['Cerveja pilsen lata 350 ml'].id, partes: 12 });
  await p('Guaraná lata', 'Refrigerantes', 6, 3.2, 60, 24, { codigo: '7890000000048', favorito: true }); await p('Cola 2 L', 'Refrigerantes', 13, 8.5, 18, 6, { codigo: '7890000000055' }); await p('Água sem gás 500 ml', 'Refrigerantes', 3.5, 1.1, 90, 24, { codigo: '7890000000062', favorito: true }); await p('Energético 473 ml', 'Refrigerantes', 14, 8.9, 5, 12, { codigo: '7890000000079' });
  await p('Whisky 8 anos 1 L', 'Destilados', 110, 72, 4, 2); await p('Cachaça ouro 700 ml', 'Destilados', 38, 21, 6, 2); await p('Vodka 1 L', 'Destilados', 45, 27, 3, 3);
  await p('Dose de whisky', 'Doses', 15, 0, 0, 0, { tipo: 'dose', base_id: P['Whisky 8 anos 1 L'].id, partes: 20, favorito: true }); await p('Dose de cachaça', 'Doses', 6, 0, 0, 0, { tipo: 'dose', base_id: P['Cachaça ouro 700 ml'].id, partes: 14, favorito: true }); await p('Dose de vodka', 'Doses', 9, 0, 0, 0, { tipo: 'dose', base_id: P['Vodka 1 L'].id, partes: 20 });
  await p('Coxinha', 'Salgados', 7, 2.6, 48, 8, { favorito: true }); await p('Pastel de queijo', 'Salgados', 9, 3.4, 15, 8); await p('Amendoim torrado', 'Salgados', 5, 2.2, 40, 10); await p('Pão de queijo', 'Salgados', 5, 1.8, 0, 0, { controla: false });
  await p('Brigadeiro', 'Doces', 4, 1.3, 30, 10); await p('Paçoca', 'Doces', 1.5, 0.6, 100, 20); await p('Chocolate ao leite', 'Doces', 8, 4.9, 7, 10); await p('Gelo 5 kg', 'Outros', 14, 7, 12, 5, { favorito: true }); await p('Carvão 3 kg', 'Outros', 19, 11, 9, 4); await p('Isqueiro', 'Outros', 6, 2.8, 25, 5);
  const cli = {}; for (const [n, t, l] of [['Carlos Menezes', '(11) 90000-0001', 200], ['Dona Lúcia', '(11) 90000-0002', 150], ['Marcos do Bar', '(11) 90000-0003', 400]]) { cli[n] = uuid(); await g('cliente_salvar', { id: cli[n], nome: n, telefone: t, limite: l, endereco: 'Rua das Palmeiras, ' + (100 + Object.keys(cli).length * 7) }); }
  const em = n => { const d = new Date(Date.now() + n * 864e5); return d.toISOString().slice(0, 10); };
  await g('conta_salvar', { descricao: 'Distribuidora de bebidas', tipo: 'boleto', fornecedor: 'Distribuidora Central', categoria: 'Mercadoria', valor: 1840.5, vencimento: em(-1) }); await g('conta_salvar', { descricao: 'Energia', tipo: 'boleto', categoria: 'Energia', valor: 412.8, vencimento: em(4) }); await g('conta_salvar', { descricao: 'Aluguel', tipo: 'pix', categoria: 'Aluguel', valor: 2200, vencimento: em(12), repetir: 'mes', vezes: 12 });
  // Uma semana de vendas de exemplo, enviadas como se fossem de um aparelho sem internet.
  const nomes = Object.keys(P), ops = [], op = async (tipo, dados, quando) => { const corpo = JSON.stringify({ id: uuid(), tipo, quando: quando.toISOString(), dados }); ops.push({ sessao: s.sessao, corpo, assinatura: await assinar(corpo, s.token) }); };
  let semente = 7, n = 0; const sorte = k => { semente = (semente * 1103515245 + 12345) % 2147483648; return Math.floor((semente / 2147483648) * k); };
  for (let d = -6; d <= -1; d++) {
    const t = (h, m = 0) => { const x = new Date(); x.setDate(x.getDate() + d); x.setHours(h, m, 0, 0); return x; }, cx = uuid(), tot = { dinheiro: 100, pix: 0, debito: 0, credito: 0 };
    await op('caixa_abrir', { id: cx, saldo_inicial: 100 }, t(9));
    for (let i = 0; i < 5 + sorte(5); i++) {
      const itens = Array.from({ length: 1 + sorte(3) }, () => { const nome = nomes[[0, 1, 4, 6, 11, 12, 14, 16, 18, 19, 21][sorte(11)]]; return { produto_id: P[nome].id, nome, qtd: 1 + sorte(3), preco: P[nome].preco, desconto: 0 }; }), total = itens.reduce((a, x) => a + x.qtd * x.preco, 0), forma = ['dinheiro', 'pix', 'pix', 'debito', 'credito'][sorte(5)];
      const fiado = i === 3 && d % 3 === 0; if (!fiado) tot[forma] += total;
      await op('venda', { id: uuid(), numero: `1-${String(++n).padStart(4, '0')}`, caixa_id: cx, vendedor_id: sorte(2) ? bruno : a.usuario_id, cliente_id: fiado ? cli['Carlos Menezes'] : null, itens, desconto: 0, total, pagamentos: [{ forma: fiado ? 'fiado' : forma, valor: total }], troco: 0 }, t(10 + i, sorte(60)));
    }
    await op('caixa_fechar', { id: cx, contado: { ...tot, dinheiro: tot.dinheiro - (d === -3 ? 5 : 0) } }, t(22));
  }
  await rpc('pdv_enviar', { p_aparelho: a.token, p_ops: ops });
  await guardar('seq', n);
}
