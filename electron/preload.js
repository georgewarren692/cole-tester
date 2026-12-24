// The few things the screens may ask the desktop shell for. Nothing else from Electron reaches the page.
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('desktop', {
  getStartup: () => ipcRenderer.invoke('startup:get'),
  setStartup: (on) => ipcRenderer.invoke('startup:set', !!on),
  // Reports: save the one on the page as a PDF, and which printers there are.
  savePdf: (name) => ipcRenderer.invoke('report:pdf', String(name)),
  printers: () => ipcRenderer.invoke('report:printers'),
  // Updates: what's happening, a check now, install the downloaded one (restarts the app).
  getUpdate: () => ipcRenderer.invoke('update:get'),
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  onUpdate: (cb) => { const f = (e, u) => cb(u); ipcRenderer.on('update:state', f); return () => ipcRenderer.removeListener('update:state', f) },
})
