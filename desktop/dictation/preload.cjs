'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('dictation', {
  status: () => ipcRenderer.invoke('dictation:status'),
  model: () => ipcRenderer.invoke('dictation:model'),
  transcribe: (provider, language, samples) => ipcRenderer.invoke('dictation:transcribe', provider, language, samples),
  copy: text => ipcRenderer.invoke('dictation:copy', text),
  onLanguage: fn => { ipcRenderer.on('dictation:language', (_, language) => fn(language)); }
});
