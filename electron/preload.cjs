const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('fmipDesktop', {
  platform: 'ELECTRON',
  appVersion: '2.6.0',
  osPlatform: process.platform,
  clearCacheAndReload: () => ipcRenderer.invoke('fmip:clear-cache-and-reload'),
});
