const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('fmipDesktop', {
  platform: 'ELECTRON',
  appVersion: '2.6.0',
  osPlatform: process.platform,
});
