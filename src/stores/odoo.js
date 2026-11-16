import { defineStore } from 'pinia'
import { useAuthStore } from './auth'

export const useOdooStore = defineStore('odoo', {
  state: () => ({ status: null }),
  actions: {
    auth() { const a=useAuthStore(); return { usuario:a.usuario,clave:a.clave } },
    api() {
      if (!window.electronAPI?.odooSearch) throw new Error('Abra el módulo en Electron (npm run dev) para conectarse a Speed y Odoo.')
      return window.electronAPI
    },
    async loadStatus() { this.status=await this.api().odooStatus(this.auth()); return this.status },
    async configure(settings) { await this.api().odooConfigure(this.auth(),settings); await this.loadStatus() },
    async search(search) {
      try {
        return await this.api().odooSearch(this.auth(),search)
      } catch (error) {
        const message = String(error?.message || '')
          .replace(/^Error invoking remote method '[^']+':\s*/, '')
          .replace(/^Error:\s*/, '')
        const unavailable = [
          'PICK no encontrado.',
          'Solo se admiten PICK finalizados.',
          'El PICK debe tener un único OUT relacionado y finalizado.',
          'El PICK de REA debe tener un único INT relacionado y finalizado.',
          'El PICK debe estar vinculado a una venta confirmada.',
          'El PICK no tiene productos movidos.'
        ]
        throw new Error(unavailable.includes(message)
          ? 'No se encontró un PICK disponible para registrar la incidencia.'
          : message || 'No se pudo consultar el PICK. Intente nuevamente.')
      }
    },
    save(token,input) { return this.api().odooSave(this.auth(),token,input) },
    snapshot(id) { return this.api().odooSnapshot(this.auth(),id) },
    closeIncident(input) { return this.api().incidentClose(this.auth(),input) },
    listEvidence(id) { return this.api().incidentEvidenceList(this.auth(),id) },
    addEvidence(id,evidence) { return this.api().incidentEvidenceAdd(this.auth(),id,evidence) },
    deleteEvidence(id,evidenceId) { return this.api().incidentEvidenceDelete(this.auth(),id,evidenceId) },
    download(args) { return this.api().odooDownload(this.auth(),args) },
    downloadEvidence(args) { return this.api().odooEvidenceDownload(this.auth(),args) },
    openEvidence(args) { return this.api().odooEvidenceOpen(this.auth(),args) }
  }
})
