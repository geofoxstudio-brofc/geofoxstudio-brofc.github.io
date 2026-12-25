// Gera arquivos .xlsx de verdade, sem biblioteca, e lê CSV.
const crcT = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = b => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
function zip(arqs) {
  const enc = new TextEncoder(), partes = [], dir = []; let pos = 0;
  for (const [nome, txt] of arqs) {
    const n = enc.encode(nome), d = enc.encode(txt), cab = (sig, extra) => { const v = new DataView(new ArrayBuffer(extra ? 46 : 30)); v.setUint32(0, sig, true); const o = extra ? 2 : 0; if (extra) v.setUint16(4, 20, true); v.setUint16(4 + o, 20, true); v.setUint16(6 + o, 0x800, true); v.setUint16(12 + o, 0x5821, true); v.setUint32(14 + o, crc(d), true); v.setUint32(18 + o, d.length, true); v.setUint32(22 + o, d.length, true); v.setUint16(26 + o, n.length, true); if (extra) v.setUint32(42, pos, true); return new Uint8Array(v.buffer); };
    partes.push(cab(0x04034b50), n, d); dir.push(cab(0x02014b50, true), n); pos += 30 + n.length + d.length;
  }
  const tam = dir.reduce((s, x) => s + x.length, 0), f = new DataView(new ArrayBuffer(22));
  f.setUint32(0, 0x06054b50, true); f.setUint16(8, arqs.length, true); f.setUint16(10, arqs.length, true); f.setUint32(12, tam, true); f.setUint32(16, pos, true);
  return new Blob([...partes, ...dir, new Uint8Array(f.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
const x = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const col = i => (i > 25 ? String.fromCharCode(64 + Math.floor(i / 26)) : '') + String.fromCharCode(65 + (i % 26));
/** abas: [{nome, colunas: [{t, reais, larg}], linhas: [[...]]}] */
export function xlsx(abas) {
  const folha = a => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${a.colunas.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.larg || (c.reais ? 14 : 18)}" customWidth="1"/>`).join('')}</cols><sheetData>${[a.colunas.map(c => c.t), ...a.linhas].map((l, r) => `<row r="${r + 1}">${l.map((v, i) => (v === null || v === undefined || v === '' ? '' : typeof v === 'number' ? `<c r="${col(i)}${r + 1}" s="${a.colunas[i].reais ? 2 : 0}"><v>${v}</v></c>` : `<c r="${col(i)}${r + 1}" t="inlineStr" s="${r ? 0 : 1}"><is><t xml:space="preserve">${x(v)}</t></is></c>`)).join('')}</row>`).join('')}</sheetData></worksheet>`;
  const h = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', T = 'http://schemas.openxmlformats.org', O = T + '/officeDocument/2006/relationships';
  return zip([
    ['[Content_Types].xml', `${h}<Types xmlns="${T}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${abas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${h}<Relationships xmlns="${T}/package/2006/relationships"><Relationship Id="rId1" Type="${O}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${h}<workbook xmlns="${T}/spreadsheetml/2006/main" xmlns:r="${O}"><sheets>${abas.map((a, i) => `<sheet name="${x(a.nome.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${h}<Relationships xmlns="${T}/package/2006/relationships">${abas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${O}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${abas.length + 1}" Type="${O}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${h}<styleSheet xmlns="${T}/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;R$&quot;\\ #,##0.00;[Red]\\-&quot;R$&quot;\\ #,##0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFD36B"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf xfId="0"/><xf xfId="0" fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf xfId="0" numFmtId="164" applyNumberFormat="1"/></cellXfs></styleSheet>`],
    ...abas.map((a, i) => [`xl/worksheets/sheet${i + 1}.xml`, folha(a)]),
  ]);
}
/** Lê CSV do Excel ou do Nex: descobre separador e acentuação sozinho. */
export async function lerCsv(arquivo) {
  const b = new Uint8Array(await arquivo.arrayBuffer());
  let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { t = new TextDecoder('windows-1252').decode(b); }
  t = t.replace(/^\ufeff/, '');
  const l1 = t.split(/\r?\n/).find(l => l.trim()) || '', sep = [';', '\t', ','].reduce((m, s) => (l1.split(s).length > l1.split(m).length ? s : m), ';');
  const linhas = []; let c = '', l = [], asp = false;
  for (let i = 0; i < t.length; i++) {
    const k = t[i];
    if (asp) { if (k === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else asp = false; } else c += k; }
    else if (k === '"' && !c) asp = true; else if (k === sep) { l.push(c.trim()); c = ''; } else if (k === '\n') { l.push(c.trim()); if (l.some(Boolean)) linhas.push(l); l = []; c = ''; } else if (k !== '\r') c += k;
  }
  l.push(c.trim()); if (l.some(Boolean)) linhas.push(l);
  return linhas;
}
