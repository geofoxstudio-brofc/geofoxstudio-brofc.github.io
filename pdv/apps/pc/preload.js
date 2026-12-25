const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('TampinhaApp', { abrir: url => ipcRenderer.send('abrir', String(url)), salvar: (nome, dados) => ipcRenderer.invoke('salvar', String(nome), dados), pdf: nome => ipcRenderer.send('pdf', String(nome)) });
ipcRenderer.on('pdf-pronto', (_, nome) => window.postMessage({ tampinha: 'pdf', nome }, '*'));
