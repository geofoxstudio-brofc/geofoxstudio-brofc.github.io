// Conversa entre os aparelhos e o PC da loja, dentro do Wi-Fi: achar o PC, reconhecer que é ele mesmo e falar por conexão cifrada.
const crypto = require('node:crypto'), dgram = require('node:dgram'), https = require('node:https'), tls = require('node:tls'), os = require('node:os');
const PORTA = Number(process.env.TAMPINHA_PORTA) || 47800, PERGUNTA = 'TAMPINHA?1';

// ---------- identidade do PC: um certificado feito por ele mesmo. O celular guarda a "digital" e só fala com quem tem a mesma.
const der = (t, ...p) => { const c = Buffer.concat(p), n = c.length; return Buffer.concat([Buffer.from(n < 128 ? [t, n] : n < 256 ? [t, 0x81, n] : [t, 0x82, n >> 8, n & 255]), c]); };
function certificado() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }), hex = x => Buffer.from(x, 'hex');
  const alg = der(0x30, hex('06082a8648ce3d040302')), nome = der(0x30, der(0x31, der(0x30, hex('0603550403'), der(0x0c, Buffer.from('Tampinha'))))), data = x => der(0x17, Buffer.from(x));
  const serie = crypto.randomBytes(12); serie[0] = 1;
  const tbs = der(0x30, hex('a003020102'), der(2, serie), alg, nome, der(0x30, data('200101000000Z'), data('491231235959Z')), nome, publicKey.export({ type: 'spki', format: 'der' }));
  const c = der(0x30, tbs, alg, der(3, Buffer.from([0]), crypto.sign('sha256', tbs, privateKey)));
  return { key: privateKey.export({ type: 'pkcs8', format: 'pem' }), cert: `-----BEGIN CERTIFICATE-----\n${c.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----\n` };
}
const digital = pem => crypto.createHash('sha256').update(new crypto.X509Certificate(pem).raw).digest('hex');

/** Endereços deste PC na rede da loja. */
const placas = () => Object.values(os.networkInterfaces()).flat().filter(x => x.family === 'IPv4' && !x.internal && !x.address.startsWith('169.254.'));
/** Pergunta na rede quem é o PC da loja. Fala com todos de uma vez e também um por um: há roteador que não deixa passar o recado geral. */
function procurar(ms = 2500) {
  return new Promise(fim => {
    const achados = new Map(), s = dgram.createSocket('udp4'), n = ip => ip.split('.').reduce((a, x) => a * 256 + +x, 0), ip = x => [24, 16, 8, 0].map(d => (x >>> d) & 255).join('.');
    const para = new Set(['127.0.0.1', '255.255.255.255']);
    for (const p of placas()) { const base = n(p.address) - (n(p.address) % 256), m = n(p.netmask); para.add(ip((n(p.address) | ~m) >>> 0)); for (let i = 1; i < 255; i++) para.add(ip(base + i)); }
    const manda = () => { for (const d of para) s.send(PERGUNTA, PORTA, d, () => {}); };
    let fechado = false; const fechar = () => { if (fechado) return; fechado = true; clearInterval(t); try { s.close(); } catch {} fim([...achados.values()]); };
    const t = setInterval(manda, 700); setTimeout(fechar, ms);
    s.on('error', fechar);
    s.on('message', (m, de) => { try { const r = JSON.parse(m); if (r.t !== 'tampinha' || !/^[0-9a-f]{64}$/.test(r.digital)) return; if (!achados.size) setTimeout(fechar, 500); /* cabo e Wi-Fi: nem todo endereço serve, então ficam todos, com o que respondeu na frente */ const x = achados.get(r.digital) || { nome: String(r.nome), ip: de.address, ips: [], porta: +r.porta, digital: r.digital }; achados.set(r.digital, x); x.ips = [...new Set([...x.ips, de.address, ...(Array.isArray(r.ips) ? r.ips.filter(i => /^[\d.]{7,15}$/.test(i)).slice(0, 5) : [])])]; } catch { /* recado de outro programa */ } });
    s.bind(() => { s.setBroadcast(true); manda(); });
  });
}

function conectar(d, limite) {
  return new Promise((ok, erro) => {
    const s = tls.connect({ host: d.ip, port: d.porta, rejectUnauthorized: false }), t = setTimeout(() => s.destroy(new Error('demorou')), Math.min(limite, 6000));
    s.once('error', e => { clearTimeout(t); erro(e); });
    // A conferência vem antes de mandar qualquer dado: outro aparelho no Wi-Fi não consegue se passar pelo PC da loja.
    s.once('secureConnect', () => { clearTimeout(t); if (crypto.createHash('sha256').update(s.getPeerCertificate().raw || '').digest('hex') !== d.digital) return s.destroy(new Error('outro PC')); ok(s); });
  });
}
async function pedirA(d, fn, corpo, limite) {
  const s = await conectar(d, limite), b = Buffer.from(JSON.stringify(corpo));
  return new Promise((ok, erro) => {
    const r = https.request({ method: 'POST', path: '/rest/v1/rpc/' + fn, headers: { 'Content-Type': 'application/json', 'Content-Length': b.length, Connection: 'close' }, createConnection: () => s, timeout: limite }, x => {
      const p = []; x.on('data', y => p.push(y)); x.on('end', () => ok({ status: x.statusCode, texto: Buffer.concat(p).toString() })); x.on('error', erro);
    });
    r.on('timeout', () => r.destroy(new Error('demorou'))); r.on('error', erro); r.end(b);
  });
}
/** Um PC que usa a loja de outro PC. Se o endereço mudar, procura de novo pela digital. */
class Cliente {
  constructor(destino, aoMudar) { this.d = destino; this.aoMudar = aoMudar; this.quando = 0; }
  apontar(d) { const { ips = [d.ip], porta, digital: g } = d; this.d = { ip: ips[0], porta, digital: g, ips }; this.quando = 0; this.aoMudar(this.d); }
  async pedir(fn, corpo, limite) {
    if (!this.d) return { status: 0, texto: '' };
    try { return await pedirA(this.d, fn, corpo, limite); } catch { /* tenta achar de novo */ }
    if (Date.now() - this.quando < 10000) return { status: 0, texto: '' };
    this.quando = Date.now();
    const l = [...(await procurar(1500)).flatMap(x => x.ips.map(ip => ({ ...x, ip }))), ...(this.d.ips || []).map(ip => ({ ...this.d, ip }))].filter(x => x.digital === this.d.digital && (x.ip !== this.d.ip || x.porta !== this.d.porta));
    for (const x of l) try { const r = await pedirA(x, fn, corpo, limite); this.d = { ...this.d, ip: x.ip, porta: x.porta }; this.aoMudar(this.d); return r; } catch { /* próximo */ }
    return { status: 0, texto: '' };
  }
}
module.exports = { PORTA, PERGUNTA, certificado, digital, placas, procurar, Cliente };
