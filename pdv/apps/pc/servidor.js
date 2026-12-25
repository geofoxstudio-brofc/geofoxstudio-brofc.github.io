// O banco da loja dentro do PC: liga o Postgres que vem junto, atende os aparelhos no Wi-Fi e faz as cópias de segurança.
const fs = require('node:fs'), path = require('node:path'), net = require('node:net'), https = require('node:https'), dgram = require('node:dgram'), crypto = require('node:crypto'), zlib = require('node:zlib');
const { spawn } = require('node:child_process'), { promisify } = require('node:util');
const postgres = require('postgres'), { PORTA, PERGUNTA, certificado, digital, placas } = require('./rede.js');
const win = process.platform === 'win32', scrypt = promisify(crypto.scrypt), gzip = promisify(zlib.gzip), gunzip = promisify(zlib.gunzip);
const espera = ms => new Promise(r => setTimeout(r, ms)), json = (status, x) => ({ status, texto: JSON.stringify(x) }), recusa = m => json(400, { code: 'PDV02', message: m });
/** Troca o arquivo inteiro de uma vez: se faltar luz no meio, fica o antigo. */
function gravar(p, dados) { const f = fs.openSync(p + '.novo', 'w', 0o600); try { fs.writeFileSync(f, dados); fs.fsyncSync(f); } finally { fs.closeSync(f); } fs.renameSync(p + '.novo', p); }
const lerJson = p => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };
const trancar = (k, b) => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', k, iv), d = Buffer.concat([c.update(b), c.final()]); return { iv: iv.toString('base64'), selo: c.getAuthTag().toString('base64'), dados: d.toString('base64') }; };
const destrancar = (k, x) => { const d = crypto.createDecipheriv('aes-256-gcm', k, Buffer.from(x.iv, 'base64')); d.setAuthTag(Buffer.from(x.selo, 'base64')); return Buffer.concat([d.update(Buffer.from(x.dados, 'base64')), d.final()]); };
const doPin = (pin, sal) => scrypt(String(pin), sal, 32, { N: 65536, r: 8, p: 1, maxmem: 2 ** 27 });
const livre = () => new Promise((ok, e) => { const s = net.createServer(); s.on('error', e); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });

const CONFIG = `
listen_addresses = '127.0.0.1'
unix_socket_directories = ''
max_connections = 24
shared_buffers = 64MB
max_wal_size = 256MB
min_wal_size = 48MB
jit = off
max_parallel_workers_per_gather = 0
log_timezone = 'America/Sao_Paulo'
log_min_error_statement = panic
# Venda concluída = gravada de verdade no disco, mesmo se faltar luz no segundo seguinte.
fsync = on
synchronous_commit = on
full_page_writes = on
${win ? 'wal_sync_method = fsync\n' : ''}`;
const ANTES = `
do $$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if; end $$;
create schema if not exists realtime;
create or replace function realtime.send(payload jsonb, event text, topic text, private boolean) returns void language sql as $$ select pg_notify('tampinha', topic) $$;
revoke all on schema public from public; grant usage on schema public to anon;`;

class Loja {
  /** pasta: dados deste PC. pg: pasta do Postgres. sql: instalar.sql. copias: onde guardar as cópias. */
  constructor({ pasta, pg, sql, copias, porta = PORTA, diga = () => {} }) { Object.assign(this, { pasta, pg, sql, copias, diga, porta, via: { pg, dados: pasta }, banco: path.join(pasta, 'banco'), v: Date.now(), esperando: new Set(), instalada: false, ligada: false, ultimaCopia: 0, copiadoAte: 0, comPin: new Set() }); }
  arq(n) { return path.join(this.pasta, n); }
  get bancoVia() { return path.join(this.via.dados, 'banco'); }
  /** O Postgres não cria o banco numa pasta com acento (C:\Users\João). Aí ele entra por um atalho sem acento, que leva às mesmas pastas. */
  acharCaminho() {
    this.via = { pg: this.pg, dados: this.pasta }; if (!win || !/[^\x20-\x7e]/.test(this.pg + this.pasta)) return;
    const alvo = this.via, a = this.segredos.atalho, certo = d => { try { return Object.entries(alvo).every(([n, p]) => fs.realpathSync.native(path.join(d, n)) === fs.realpathSync.native(p)); } catch { return false; } };
    if (!a || !certo(a)) {
      if (a) try { for (const n in alvo) fs.unlinkSync(path.join(a, n)); fs.rmdirSync(a); } catch { /* já não existe */ }
      const d = path.join(process.env.ProgramData || 'C:\\ProgramData', 'Sistema-Disk-' + crypto.randomBytes(5).toString('hex')); fs.mkdirSync(d);
      for (const [n, p] of Object.entries(alvo)) fs.symlinkSync(p, path.join(d, n), 'junction');
      this.segredos.atalho = d; this.guardarSegredos();
    }
    this.via = { pg: path.join(this.segredos.atalho, 'pg'), dados: path.join(this.segredos.atalho, 'dados') };
  }
  /** Roda uma ferramenta do Postgres. Sem canos abertos: no Windows o banco os herdaria e a espera não acabaria nunca. */
  rodar(nome, args, limite = 120000) {
    return new Promise((ok, erro) => {
      const log = fs.openSync(this.arq('preparo.log'), 'a'), p = spawn(path.join(this.via.pg, 'bin', nome + (win ? '.exe' : '')), args, { stdio: ['ignore', log, log], windowsHide: true, env: { ...process.env, LC_ALL: 'C', PGTZ: 'America/Sao_Paulo' } }), t = setTimeout(() => p.kill(), limite);
      p.on('error', e => { clearTimeout(t); fs.closeSync(log); erro(e); }); p.on('exit', c => { clearTimeout(t); fs.closeSync(log); ok(c); });
    });
  }
  async ligar() {
    fs.mkdirSync(this.pasta, { recursive: true });
    this.segredos = lerJson(this.arq('segredos.json'));
    if (!this.segredos) { this.segredos = { dono: crypto.randomBytes(24).toString('hex'), anon: crypto.randomBytes(24).toString('hex'), copia: crypto.randomBytes(32).toString('hex'), tls: certificado(), chaves: {} }; this.guardarSegredos(); }
    this.acharCaminho();
    if (!fs.existsSync(path.join(this.banco, 'PG_VERSION'))) await this.criarBanco();
    await this.iniciarBanco();
    const comum = { host: '127.0.0.1', port: this.portaBanco, database: 'postgres', onnotice: () => {}, connect_timeout: 10, fetch_types: false };
    this.dono = postgres({ ...comum, user: 'tampinha', password: this.segredos.dono, max: 2 });
    await this.atualizar();
    this.anon = postgres({ ...comum, user: 'anon', password: this.segredos.anon, max: 8, connection: { statement_timeout: 90000 } });
    this.funcoes = Object.fromEntries((await this.dono`select p.proname, coalesce(json_object_agg(a.nome, format_type(a.tipo, null)) filter (where a.nome is not null), '{}')::text args from pg_proc p left join lateral unnest(p.proargnames, p.proargtypes::oid[]) a(nome, tipo) on true where p.pronamespace = 'public'::regnamespace and p.proname like 'pdv\\_%' group by p.oid, p.proname`).map(x => [x.proname, JSON.parse(x.args)]));
    await this.lerLoja();
    await this.dono.listen('tampinha', () => this.avisar());
    await this.abrirPorta();
    const l = this.listaCopias()[0]; if (l) this.ultimaCopia = l.quando;
    this.relogio = setInterval(() => this.talvezCopiar(), 600000); setTimeout(() => this.talvezCopiar(), 120000).unref?.();
    this.ligada = true;
    return this;
  }
  guardarSegredos() { gravar(this.arq('segredos.json'), JSON.stringify(this.segredos)); }
  async criarBanco() {
    this.diga('criando o banco');
    const novo = this.banco + '-novo', senha = this.arq('senha.tmp');
    fs.rmSync(novo, { recursive: true, force: true }); fs.writeFileSync(senha, this.segredos.dono, { mode: 0o644 });
    try { if (await this.rodar('initdb', ['-D', path.join(this.via.dados, 'banco-novo'), '-U', 'tampinha', '--pwfile=' + path.join(this.via.dados, 'senha.tmp'), '-E', 'UTF8', '--locale=C', '--locale-provider=icu', '--icu-locale=pt-BR', '-A', 'scram-sha-256', '-k'])) throw new Error('Não consegui criar o banco neste PC. ' + this.fimDoLog()); } finally { fs.rmSync(senha, { force: true }); }
    fs.appendFileSync(path.join(novo, 'postgresql.conf'), CONFIG);
    fs.renameSync(novo, this.banco); // só passa a valer depois de pronto
  }
  fimDoLog() { try { return fs.readFileSync(this.arq('preparo.log'), 'utf8').trim().split('\n').slice(-3).join(' ').slice(-400); } catch { return ''; } }
  async iniciarBanco() {
    for (const a of ['preparo.log', 'banco.log']) try { if (fs.statSync(this.arq(a)).size > 5e6) fs.renameSync(this.arq(a), this.arq(a + '.antigo')); } catch { /* ainda não existe */ }
    await this.pararBanco(); // sobrou ligado de um fechamento forçado
    this.portaBanco ||= await livre();
    // Depois de uma queda de luz o próprio Postgres refaz o que faltava antes de responder: pode levar um tempo.
    if (await this.rodar('pg_ctl', ['start', '-D', this.bancoVia, '-w', '-t', '300', '-l', path.join(this.via.dados, 'banco.log'), '-o', '-p ' + this.portaBanco], 320000)) throw new Error('O banco deste PC não abriu. ' + this.fimDoLog());
  }
  async pararBanco() { if (fs.existsSync(path.join(this.banco, 'postmaster.pid')) && !(await this.rodar('pg_ctl', ['status', '-D', this.bancoVia]))) await this.rodar('pg_ctl', ['stop', '-D', this.bancoVia, '-m', 'fast', '-w', '-t', '60']); }
  async atualizar() {
    const sql = fs.readFileSync(this.sql, 'utf8'), marca = 'tampinha ' + crypto.createHash('sha256').update(ANTES + sql).digest('hex').slice(0, 32), [x] = await this.dono`select obj_description(to_regnamespace('pdv')::oid, 'pg_namespace') m, to_regclass('pdv.loja') is not null tem`;
    await this.dono.unsafe(`do $$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if; end $$; alter role anon login password '${this.segredos.anon}'`).simple();
    if (x.m === marca) return;
    if (x.tem) { await this.lerLoja(); if (this.instalada) await this.copiar('antes de atualizar'); }
    this.diga('preparando o banco');
    // Vai num pedido só: ou entra tudo, ou nada muda.
    await this.dono.unsafe(`${ANTES} ${sql}\n; comment on schema pdv is '${marca}';`).simple();
  }
  async lerLoja() { const [l] = await this.dono`select nome, canal from pdv.loja`; this.instalada = !!l; this.nome = l?.nome; this.canal = l?.canal; }
  codigoInstalar() { return this.dono`select pdv.novo_codigo('instalar', '1 day') c`.then(r => r[0].c); }

  // ---------- pedidos dos aparelhos (mesmas funções e permissões do banco)
  async chamar(fn, corpo) {
    corpo ||= {};
    if (fn === 'mudou') return this.mudou(corpo);
    if (!this.ligada && fn !== 'pdv_situacao') return json(503, { message: 'O banco está abrindo.' });
    if (fn === 'copia') { const r = await this.chamar('pdv_exportar', { p_token: corpo.p_token }); return r.status === 200 ? { status: 200, texto: await this.montarCopia() } : r; }
    const args = Object.hasOwn(this.funcoes, fn) && this.funcoes[fn]; if (!args) return json(404, { code: 'PGRST202', message: 'Função desconhecida.' });
    const ks = Object.keys(corpo).filter(k => Object.hasOwn(args, k)), vs = ks.map(k => corpo[k] == null ? null : /^jsonb?$/.test(args[k]) ? JSON.stringify(corpo[k]) : Array.isArray(corpo[k]) ? '{' + corpo[k].map(x => '"' + String(x).replace(/["\\]/g, '\\$&') + '"').join(',') + '}' : String(corpo[k]));
    try {
      const [r] = await this.anon.unsafe(`select to_json(public.${fn}(${ks.map((k, i) => `${k} => $${i + 1}::text::${args[k]}`).join(', ')}))::text r`, vs, { prepare: true });
      await this.depois(fn, corpo, r.r);
      return { status: 200, texto: r.r ?? 'null' };
    } catch (e) {
      if (/^(CONNE|CONNECT|ECONN|57P0)/.test(e.code || '')) { this.religar(); return json(503, { message: 'O banco está abrindo.' }); }
      return json(400, { code: e.code, message: e.message });
    }
  }
  /** O PIN do Admin tranca as cópias de segurança: é com ele que se abre uma cópia em outro PC. */
  async depois(fn, corpo, texto) {
    if (fn === 'pdv_instalar') { await this.lerLoja(); await this.guardarPin(JSON.parse(texto).usuario_id, corpo.p_pin); setTimeout(() => this.talvezCopiar(), 60000).unref?.(); }
    if (fn === 'pdv_entrar') { const r = JSON.parse(texto); if (r.token && r.usuario.papel === 'admin') this.guardarPin(r.usuario.id, corpo.p_pin).catch(() => {}); }
    if (fn === 'pdv_gravar' && corpo.p_tipo === 'loja_salvar') await this.lerLoja();
    // Aparelho ou pessoa nova: a próxima cópia não espera as 3 horas.
    if (/^pdv_conectar/.test(fn) && JSON.parse(texto).token || fn === 'pdv_gravar' && corpo.p_tipo === 'usuario_salvar') this.pressa = true;
  }
  async guardarPin(id, pin) {
    const m = id + crypto.createHmac('sha256', this.segredos.copia).update(String(pin)).digest('hex'); if (this.comPin.has(m)) return;
    const sal = crypto.randomBytes(16); this.segredos.chaves[id] = { sal: sal.toString('base64'), ...trancar(await doPin(pin, sal), Buffer.from(this.segredos.copia, 'hex')) }; this.guardarSegredos(); this.comPin.add(m);
  }
  religar() { return (this.religando ||= (async () => { this.diga('religando o banco'); try { await this.iniciarBanco(); } catch (e) { this.diga(e.message); await espera(10000); } })().finally(() => { this.religando = null; })); }
  avisar() { this.v++; for (const f of this.esperando) f(); }
  /** O aparelho pergunta "mudou algo?" e a resposta só vai quando mudar, ou depois de 25 segundos. */
  async mudou({ canal, v }) {
    if (!this.canal || canal !== this.canal) return json(403, { code: 'PDV01', message: 'Canal desconhecido.' });
    if (v === this.v) await new Promise(ok => { const f = () => { clearTimeout(t); this.esperando.delete(f); ok(); }, t = setTimeout(f, 25000); this.esperando.add(f); });
    return json(200, { v: this.v });
  }
  atender(req, res) {
    const fim = r => { res.writeHead(r.status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(r.texto); };
    const fn = /^\/rest\/v1\/rpc\/(\w{1,60})$/.exec(req.url)?.[1];
    // Site aberto num navegador não entra; criar a loja, só na tela deste PC.
    if (req.method !== 'POST' || !fn || req.headers.origin || fn === 'pdv_instalar') return fim(json(403, { message: 'Não.' }));
    const p = []; let n = 0;
    req.on('data', d => { n += d.length; if (n > 16e6) return req.destroy(); p.push(d); });
    req.on('end', async () => { let c; try { c = JSON.parse(Buffer.concat(p).toString() || '{}'); } catch { return fim(json(400, { message: 'Pedido inválido.' })); } fim(await this.chamar(fn, c).catch(e => json(500, { message: e.message }))); });
    req.on('error', () => {});
  }
  async abrirPorta() {
    const s = (this.http = https.createServer({ key: this.segredos.tls.key, cert: this.segredos.tls.cert, keepAliveTimeout: 65000 }, (a, b) => this.atender(a, b)));
    s.on('tlsClientError', () => {}); this.digital = digital(this.segredos.tls.cert); this.portaRede = null;
    for (let p = this.porta; p < this.porta + 10 && !this.portaRede; p++) await new Promise(ok => { const e = () => { s.off('listening', l); ok(); }, l = () => { s.off('error', e); this.portaRede = p; ok(); }; s.once('error', e); s.once('listening', l); s.listen(p); });
    s.on('error', e => this.diga(e.message)); if (!this.portaRede) this.diga('nenhuma porta livre');
    const u = (this.udp = dgram.createSocket({ type: 'udp4', reuseAddr: true }));
    u.on('error', e => this.diga(e.message));
    u.on('message', (m, de) => { if (String(m) === PERGUNTA && this.instalada) u.send(JSON.stringify({ t: 'tampinha', nome: this.nome, porta: this.portaRede, digital: this.digital, ips: placas().map(p => p.address).slice(0, 5) }), de.port, de.address, () => {}); });
    await new Promise(ok => { u.once('error', ok); u.bind(this.porta, ok); });
  }
  endereco() { return { ips: placas().map(p => p.address), porta: this.portaRede, digital: this.digital }; }

  // ---------- cópias de segurança
  listaCopias() { try { return fs.readdirSync(this.copias).filter(x => /^copia \d{4}-\d\d-\d\d\.(sistemadisk|tampinha)$/.test(x)).map(x => ({ nome: x, quando: fs.statSync(path.join(this.copias, x)).mtimeMs })).sort((a, b) => b.nome.localeCompare(a.nome)); } catch { return []; } }
  async montarCopia() {
    const partes = [];
    await this.dono.begin('isolation level repeatable read read only', async t => {
      for (const { n } of await t`select relname n from pg_class where relnamespace = 'pdv'::regnamespace and relkind = 'r' and relname not in ('backups', 'codigos') order by 1`) partes.push(`${JSON.stringify(n)}:${(await t.unsafe(`select coalesce(json_agg(to_json(q)), '[]')::text x from pdv.${n} q`))[0].x}`);
      partes.seq = (await t`select json_object_agg(sequencename, coalesce(last_value, 0))::text x from pg_sequences where schemaname = 'pdv'`)[0].x;
      partes.adm = (await t`select id from pdv.usuarios where papel = 'admin' and ativo`).map(x => x.id);
    });
    const dentro = await gzip(`{"sequencias":${partes.seq},"tls":${JSON.stringify(this.segredos.tls)},"tabelas":{${partes.join(',')}}}`);
    return JSON.stringify({ tampinha: 'copia', formato: 1, loja: this.nome, quando: new Date().toISOString(), chaves: Object.entries(this.segredos.chaves).filter(([id]) => partes.adm.includes(id)).map(([id, c]) => ({ id, ...c })), ...trancar(Buffer.from(this.segredos.copia, 'hex'), dentro) });
  }
  async copiar(motivo) {
    const v = this.v, h = new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10); fs.mkdirSync(this.copias, { recursive: true });
    gravar(path.join(this.copias, motivo ? `${motivo} ${h}.sistemadisk` : `copia ${h}.sistemadisk`), await this.montarCopia());
    if (!motivo) { this.ultimaCopia = Date.now(); this.copiadoAte = v; }
    // Ficam as 15 mais novas e a primeira de cada mês.
    const l = this.listaCopias(), mes = new Set(l.map(x => l.filter(y => y.nome.slice(0, 13) === x.nome.slice(0, 13)).at(-1).nome));
    l.forEach((x, i) => { if (i >= 15 && !mes.has(x.nome)) fs.rmSync(path.join(this.copias, x.nome), { force: true }); });
  }
  async talvezCopiar() {
    if (!this.instalada || this.copiando || !this.pressa && (this.v === this.copiadoAte && this.ultimaCopia || Date.now() - this.ultimaCopia < 3 * 36e5)) return;
    this.copiando = true; this.pressa = false; try { await this.copiar(); this.falhaCopia = null; } catch (e) { this.falhaCopia = e.message; this.diga('cópia: ' + e.message); } this.copiando = false;
  }
  /** Traz a loja inteira de uma cópia para este PC: pessoas, PINs, vendas e os celulares já conectados. */
  async restaurar(texto, pin, aparelho) {
    if (this.instalada) return recusa('Este PC já tem uma loja.');
    let c; try { c = JSON.parse(texto); } catch { /* cai no aviso */ } if (c?.tampinha !== 'copia') return recusa('Este arquivo não é uma cópia do Sistema-Disk.');
    let k; for (const x of c.chaves) try { k = destrancar(await doPin(pin, Buffer.from(x.sal, 'base64')), x); break; } catch { /* não é o PIN deste Admin */ }
    if (!k) return recusa('Este PIN não abre a cópia. Use o PIN de Admin que valia no dia em que ela foi feita.');
    let d; try { d = JSON.parse(await gunzip(destrancar(k, c))); } catch { return recusa('Este arquivo está estragado. Tente outra cópia.'); }
    const a = await this.dono.begin(async t => {
      await t`set local session_replication_role = replica`;
      const cols = Object.groupBy(await t`select table_name t, column_name c from information_schema.columns where table_schema = 'pdv' and is_generated = 'NEVER'`, x => x.t);
      for (const [n, l] of Object.entries(d.tabelas)) {
        if (!cols[n]) continue; await t.unsafe(`delete from pdv.${n}`); if (!l.length) continue;
        const u = cols[n].map(x => x.c).filter(x => x in l[0]).map(x => `"${x}"`).join(', ');
        for (let i = 0; i < l.length; i += 5000) await t.unsafe(`insert into pdv.${n} (${u}) overriding system value select ${u} from json_populate_recordset(null::pdv.${n}, $1::text::json)`, [JSON.stringify(l.slice(i, i + 5000))]);
      }
      for (const [s, v] of Object.entries(d.sequencias)) if (v) await t.unsafe(`select setval('pdv.${s}', ${BigInt(v)})`);
      // Os celulares podem estar mais adiantados que a cópia: todos leem tudo de novo.
      const [{ m }] = await t`select setval('pdv.versao_seq', nextval('pdv.versao_seq') + 1000000) m`;
      for (const n of ['produtos', 'clientes', 'categorias']) await t.unsafe(`update pdv.${n} set versao = nextval('pdv.versao_seq')`);
      await t`update pdv.loja set versao_min = ${m}`;
      return (await t`select pdv.novo_aparelho(${aparelho || 'Computador'})::text a`)[0].a;
    });
    this.segredos.copia = k.toString('hex'); this.segredos.chaves = Object.fromEntries(c.chaves.map(({ id, ...x }) => [id, x])); this.segredos.tls = d.tls; this.guardarSegredos();
    await this.lerLoja(); await this.fecharPorta(); await this.abrirPorta();
    return { status: 200, texto: a };
  }
  async fecharPorta() { this.avisar(); this.http?.closeAllConnections(); await new Promise(r => this.http?.listening ? this.http.close(r) : r()); try { this.udp?.close(); } catch { /* já fechada */ } }
  async desligar() {
    this.ligada = false; clearInterval(this.relogio); await this.fecharPorta().catch(() => {});
    if (this.instalada && this.v !== this.copiadoAte && Date.now() - this.ultimaCopia > 36e5) await this.copiar().catch(() => {});
    await Promise.all([this.anon, this.dono].map(s => s?.end({ timeout: 3 }).catch(() => {}))); await this.pararBanco();
  }
}
module.exports = { Loja };
