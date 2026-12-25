const { contextBridge, ipcRenderer } = require('electron'), pede = c => (...a) => ipcRenderer.invoke('loja-' + c, ...a);
contextBridge.exposeInMainWorld('TampinhaApp', {
  abrir: url => ipcRenderer.send('abrir', String(url)), salvar: (nome, dados) => ipcRenderer.invoke('salvar', String(nome), dados), pdf: nome => ipcRenderer.send('pdf', String(nome)),
  loja: Object.fromEntries(['estado', 'procurar', 'apontar', 'criar', 'restaurar', 'pedir', 'endereco', 'abrirCopias', 'liberar'].map(c => [c, pede(c)])),
});
ipcRenderer.on('pdf-pronto', (_, nome) => window.postMessage({ tampinha: 'pdf', nome }, '*'));
