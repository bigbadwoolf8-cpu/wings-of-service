const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('wosAPI', {
  save: (key, text) => ipcRenderer.invoke('wos-save', key, text),
  load: key => ipcRenderer.invoke('wos-load', key),
  remove: key => ipcRenderer.invoke('wos-remove', key),
  asset: name => ipcRenderer.invoke('wos-asset', name),
  model: name => ipcRenderer.invoke('wos-model', name),
  sound: name => ipcRenderer.invoke('wos-sound', name),
  quit: () => ipcRenderer.invoke('wos-quit'),
  toggleFullscreen: () => ipcRenderer.invoke('wos-fullscreen'),
});
