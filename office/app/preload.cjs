// The only two things the page can do: send an order, and hear how the office is doing.
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('office', {
  act: (body) => ipcRenderer.invoke('act', body),
  onState: (listen) => {
    ipcRenderer.on('state', (_event, state) => listen(state))
    ipcRenderer.invoke('state').then((state) => state && listen(state))
  },
})
