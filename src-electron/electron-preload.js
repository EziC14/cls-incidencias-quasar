const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,
  odooStatus: (auth) => ipcRenderer.invoke('odoo:status', { auth }),
  odooConfigure: (auth, settings) => ipcRenderer.invoke('odoo:configure', { auth, settings }),
  odooSearch: (auth, search) => ipcRenderer.invoke('odoo:search', { auth, search }),
  odooSave: (auth, token, input) => ipcRenderer.invoke('odoo:save', { auth, token, input }),
  odooSnapshot: (auth, id) => ipcRenderer.invoke('odoo:snapshot', { auth, id }),
  incidentClose: (auth, input) => ipcRenderer.invoke('odoo:incident-close', { auth, input }),
  incidentEvidenceList: (auth, id) => ipcRenderer.invoke('odoo:evidence-list', { auth, id }),
  incidentEvidenceAdd: (auth, id, evidence) => ipcRenderer.invoke('odoo:evidence-add', { auth, id, evidence }),
  incidentEvidenceDelete: (auth, id, evidenceId) => ipcRenderer.invoke('odoo:evidence-delete', { auth, id, evidenceId }),
  odooDownload: (auth, args) => ipcRenderer.invoke('odoo:download', { auth, ...args }),
  odooEvidenceDownload: (auth, args) => ipcRenderer.invoke('odoo:evidence-download', { auth, ...args }),
  odooEvidenceOpen: (auth, args) => ipcRenderer.invoke('odoo:evidence-open', { auth, ...args }),
  dbLogin: (usuario, clave) => ipcRenderer.invoke('db:login', { usuario, clave }),
  dbQuery: (sql, params, usuario, clave) => ipcRenderer.invoke('db:query', { sql, params, usuario, clave })
})
