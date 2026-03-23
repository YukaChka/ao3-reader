// AO3 Reader — Electron Preload
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  toolbarAction: (action) => ipcRenderer.send('toolbar-action', action),
  saveFile: (fileName, content) => ipcRenderer.invoke('save-file', { fileName, content }),
  platform: process.platform,
  isElectron: true,
});
