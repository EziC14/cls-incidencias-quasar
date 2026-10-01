const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,
  odooStatus: (auth) => ipcRenderer.invoke('odoo:status', { auth }),
  odooConfigure: (auth, settings) => ipcRenderer.invoke('odoo:configure', { auth, settings }),
  odooSearch: (auth, search) => ipcRenderer.invoke('odoo:search', { auth, search }),
  odooSave: (auth, token, input) => ipcRenderer.invoke('odoo:save', { auth, token, input }),
  odooSnapshot: (auth, id) => ipcRenderer.invoke('odoo:snapshot', { auth, id }),
  odooDownload: (auth, args) => ipcRenderer.invoke('odoo:download', { auth, ...args }),
  odooEvidenceDownload: (auth, args) => ipcRenderer.invoke('odoo:evidence-download', { auth, ...args }),
  dbLogin: (usuario, clave) => ipcRenderer.invoke('db:login', { usuario, clave }),
  dbQuery: (sql, params, usuario, clave) => ipcRenderer.invoke('db:query', { sql, params, usuario, clave })
})
