// Recibo para imprimir (58 ou 80 mm) ou mandar por mensagem, e impressão de relatórios em PDF.
import { html, render, E, brl, qtd, dia, hora, FORMAS, cfg, aviso, nativo } from './base.js';

export function imprimir(conteudo, pagina, pdf) {
  const alvo = document.getElementById('impressao');
  document.getElementById('papel').textContent = `@page{${pagina}}`;
  render(null, alvo); render(conteudo, alvo);
  setTimeout(() => (pdf && nativo?.pdf ? nativo.pdf(pdf) : nativo?.imprimir ? nativo.imprimir() : window.print()), 60);
}
const Recibo = ({ v }) => html`<div class="recibo" style=${{ width: cfg('papel', '80') === '58' ? '48mm' : '72mm' }}>
  <h1>${E.loja.nome}</h1>${cfg('endereco') && html`<p>${cfg('endereco')}</p>`}${cfg('telefone') && html`<p>${cfg('telefone')}</p>`}
  <hr/><p>Venda ${v.numero}, ${dia(v.quando)} ${hora(v.quando)}</p><p>Atendente: ${v.vendedor || v.usuario}</p>${v.cliente && html`<p>Cliente: ${v.cliente}</p>`}${v.status === 'cancelada' && html`<p><b>VENDA CANCELADA</b></p>`}
  <hr/><table>${v.itens.map(i => html`<tr><td colspan="2">${i.nome}</td></tr><tr><td>${qtd(i.qtd)} x ${brl(i.preco)}</td><td>${brl(i.qtd * i.preco)}</td></tr>`)}</table>
  <hr/><table>${v.desconto > 0 && html`<tr><td>Desconto</td><td>-${brl(v.desconto)}</td></tr>`}${v.taxa_entrega > 0 && html`<tr><td>Entrega</td><td>${brl(v.taxa_entrega)}</td></tr>`}<tr class="total"><td>Total</td><td>${brl(v.total)}</td></tr>
    ${v.pagamentos.map(p => html`<tr><td>${FORMAS[p.forma]}</td><td>${brl(p.valor)}</td></tr>`)}${v.troco > 0 && html`<tr><td>Troco</td><td>${brl(v.troco)}</td></tr>`}</table>
  ${v.entrega && html`<hr/><p>Entregar para ${v.entrega.nome || v.cliente || ''}</p><p>${v.entrega.endereco}</p><p>${v.entrega.telefone}</p>`}${v.observacao && html`<p>Obs.: ${v.observacao}</p>`}
  <hr/><p>${cfg('rodape', '')}</p><p class="mini">Sem valor fiscal</p></div>`;
export const imprimirRecibo = v => imprimir(html`<${Recibo} v=${v}/>`, 'margin:2mm');

export function textoRecibo(v) {
  return [`*${E.loja.nome}*`, `Venda ${v.numero}, ${dia(v.quando)} ${hora(v.quando)}`, '', ...v.itens.map(i => `${qtd(i.qtd)}x ${i.nome}  ${brl(i.qtd * i.preco)}`), '',
    v.desconto > 0 && `Desconto: -${brl(v.desconto)}`, v.taxa_entrega > 0 && `Entrega: ${brl(v.taxa_entrega)}`, `*Total: ${brl(v.total)}*`, v.pagamentos.map(p => `${FORMAS[p.forma]}: ${brl(p.valor)}`).join('\n'), v.troco > 0 && `Troco: ${brl(v.troco)}`, '', cfg('rodape', '')].filter(x => x !== false).join('\n');
}
export async function mandar(texto, telefone) {
  if (nativo?.compartilhar) return nativo.compartilhar(texto);
  if (navigator.share && E.toque) { try { return await navigator.share({ text: texto }); } catch (e) { if (e.name === 'AbortError') return; } }
  const t = (telefone || '').replace(/\D/g, '');
  const url = `https://wa.me/${t.length >= 10 ? (t.startsWith('55') && t.length > 11 ? t : '55' + t) : ''}?text=${encodeURIComponent(texto)}`;
  if (nativo?.abrir) return nativo.abrir(url);
  if (!window.open(url, '_blank')) aviso('O navegador bloqueou a janela do WhatsApp.', 'erro');
}
