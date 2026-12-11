'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('tihuluDesktop', Object.freeze({
  getCapabilities: () => ipcRenderer.invoke('desktop:capabilities'),
  openStudio: (id) => ipcRenderer.invoke('desktop:open-studio', id),
  openAll: () => ipcRenderer.invoke('desktop:open-all'),
  openMacCompanion: () => ipcRenderer.invoke('desktop:mac-companion'),
  onCapabilitiesChanged: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, data) => callback(data);
    ipcRenderer.on('desktop:capabilities-changed', listener);
    return () => ipcRenderer.removeListener('desktop:capabilities-changed', listener);
  }
}));
