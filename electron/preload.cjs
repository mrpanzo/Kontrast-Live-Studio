const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('kontrastDesktop', {
  isDesktopExe: true,
  platform: process.platform,
});
