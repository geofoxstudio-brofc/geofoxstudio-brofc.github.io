// Conectar dispositivos: o QR Code que liga um celular (ou outro PC) à loja e a lista dos que já estão ligados.
import { html, useState, useEffect, useRef, E, dia, quando, aviso, tentar, perguntar, copiar, nativo, local } from '../base.js';
import { Icone, Vazio, Botao, Titulo, useConsulta, Espera } from '../ui.js';
import { gravar } from '../sessao.js';
import { modo } from '../banco.js';
import { servidor, loja } from '../nuvem.js';

const VALE = 14 * 60000; // o código do servidor vale 15 minutos
export function Dispositivos() {
  const demo = modo() === 'demo', q = useConsulta('pdv_aparelhos', {}), [c, setC] = useState(null), [estado, setEstado] = useState(''), [preso, setPreso] = useState(false), antes = useRef(null), vez = useRef(0);
  const novo = async () => {
    const v = ++vez.current; setEstado('indo');
    try {
      const { codigo } = await gravar('convite_criar', {}), s = servidor(), a = (local && (await loja?.endereco().catch(() => null))) || {}, dados = local ? { i: a.ips, p: a.porta, d: a.digital, c: codigo } : { u: s.url, k: s.chave, c: codigo };
      const link = (nativo ? 'sistemadisk://loja/' : location.href.split('#')[0]) + '#conectar=' + btoa(JSON.stringify(dados)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), Q = (await import('../../vendor/qr.js')).default(0, 'M');
      Q.addData(link); Q.make(); if (v !== vez.current) return;
      setC({ codigo, link, desenho: Q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }) }); setEstado('');
      setTimeout(() => v === vez.current && setEstado('vencido'), VALE);
    } catch (e) { if (v === vez.current) { setEstado('falhou'); aviso(e.message, 'erro'); } }
  };
  useEffect(() => { if (!demo) novo(); if (local && E.servidorAqui) loja.estado().then(x => setPreso(x.liberado === false)); return () => { vez.current = -1; }; }, []);
  // Entrou um: diz quem foi e já deixa outro QR Code pronto, porque cada um serve uma vez só.
  useEffect(() => {
    if (!q.dados) return; const l = q.dados.filter(a => a.ativo), n = antes.current && l.find(a => !antes.current.has(a.id)); antes.current = new Set(l.map(a => a.id));
    if (n && !demo) { aviso(`${n.nome} conectado`); novo(); }
  }, [q.dados]);
  const liberar = async () => { const ok = await loja.liberar(); setPreso(!ok); aviso(ok ? 'Celulares liberados' : 'O Windows não liberou. Tente de novo e responda Sim.', ok ? undefined : 'erro'); };
  const nome = async a => { const n = await perguntar({ titulo: 'Renomear ' + a.nome, motivo: 'Novo nome', botao: 'Salvar nome' }); if (n?.trim()) (await tentar(() => gravar('aparelho_salvar', { id: a.id, nome: n }), 'Nome salvo')) && q.recarregar(); };
  const tirar = async a => (await perguntar({ titulo: `Desconectar ${a.nome}?`, texto: 'Ele para de abrir o sistema na hora. Vendas que ainda não foram enviadas por ele podem se perder: confira antes.', botao: 'Desconectar', perigo: true })) && (await tentar(() => gravar('aparelho_salvar', { id: a.id, remover: true }), 'Aparelho desconectado')) && q.recarregar();
  const passos = nativo ? html`<li>No celular, instale e abra o Sistema-Disk.</li><li>Ligue o celular no mesmo Wi-Fi do PC da loja. Ele acha a loja sozinho e pede o PIN do Admin.</li><li>Não achou? Toque em Escanear QR Code e aponte a câmera para cá.</li>` : html`<li>No celular, abra a câmera e aponte para o QR Code.</li><li>Toque no link que aparecer.</li><li>Sem câmera, abra o endereço do sistema e digite o código que está embaixo do QR Code.</li>`;
  return html`<${Titulo} t="Conectar dispositivos"/>${preso && html`<p class="nota alerta"><${Icone} n="alerta" t="18"/><span>O Windows está barrando os celulares. <button type="button" class="link" onClick=${liberar}>Liberar agora</button></span></p>`}
    <div class="conectar"><section class="quadro-qr">${demo ? html`<${Vazio} icone="dispositivos" titulo="O QR Code aparece aqui" texto="A demonstração fica só neste aparelho. Na loja de verdade, o celular lê o QR Code desta tela e já conecta."/>`
      : estado === 'falhou' ? html`<${Vazio} icone="semnuvem" titulo="Sem QR Code agora" texto=${local ? 'Ele precisa da conexão com o PC da loja.' : 'Ele precisa de internet.'}><${Botao} onClick=${novo}>Tentar de novo<//><//>`
      : html`<div class=${'qr ' + estado}>${c && html`<div aria-label="QR Code para conectar" role="img" dangerouslySetInnerHTML=${{ __html: c.desenho }}></div>`}${estado === 'vencido' && html`<${Botao} tipo="principal" n="girar" onClick=${novo}>Mostrar outro QR Code<//>`}</div>
        ${!nativo && c && html`<p class="codigo">${c.codigo.slice(0, 4)} ${c.codigo.slice(4)}</p>`}<p class="nota centro">${estado === 'vencido' ? 'Este venceu.' : 'Vale por 15 minutos e serve para um aparelho. Depois aparece outro.'}</p>${c && !estado && html`<button type="button" class="link" onClick=${() => copiar(c.link, 'Link copiado')}>Copiar link para outro PC</button>`}`}</section>
    <section><h2>Como conectar</h2><ol class="passos">${passos}</ol><h2>Já conectados</h2><${Espera} q=${q}>${l => html`<ul class="linhas">${l.map(a => html`<li key=${a.id}><span><strong>${a.nome}${a.id === E.aparelho.id ? ' (este)' : ''}</strong><small>Número ${a.numero}. ${a.ativo ? 'Usado ' + quando(a.visto_em || a.criado_em).toLowerCase() : 'Desconectado em ' + dia(a.removido_em)}</small></span>${a.ativo && html`<button type="button" class="icone-so" aria-label=${'Renomear ' + a.nome} onClick=${() => nome(a)}><${Icone} n="lapis"/></button>${a.id !== E.aparelho.id && html`<button type="button" class="icone-so" aria-label=${'Desconectar ' + a.nome} onClick=${() => tirar(a)}><${Icone} n="lixo"/></button>`}`}</li>`)}</ul>`}<//></section></div>`;
}
