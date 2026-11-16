import { defineStore } from 'pinia'
import { useAuthStore } from './auth'
import { useIncidentStore } from './incident'
import { useOdooStore } from './odoo'

// Acciones de los stores que hacen reaccionar a Pernito.
// Pernito solo cambia de animación; el texto únicamente aparece al hacerle clic.
const ODOO_ACTIONS = {
  search: { think: 'Buscando el PICK en Odoo...', ok: 'PICK encontrado. Revisa los datos' },
  save: { think: 'Guardando la incidencia...', ok: 'Incidencia registrada. Buen trabajo' },
  closeIncident: { think: 'Cerrando la incidencia...', ok: 'Incidencia cerrada. Buen trabajo' },
  addEvidence: { think: 'Subiendo archivos...', ok: 'Archivos agregados' },
  deleteEvidence: { think: 'Eliminando archivo...', ok: 'Archivo eliminado' },
  snapshot: { think: 'Trayendo datos de Odoo...' },
  download: { think: 'Descargando documento...' },
  openEvidence: { think: 'Abriendo adjunto...' }
}
const INCIDENT_ACTIONS = {
  searchPedido: { think: 'Buscando el pedido en Speed...' },
  searchVale: { think: 'Buscando el vale en Speed...' },
  listarIncidencias: { think: 'Revisando incidencias...' },
  visualizar: { think: 'Abriendo la incidencia...' },
  exportarIncidencias: { think: 'Armando el Excel...', ok: 'Excel exportado' },
  importarExcel: { think: 'Importando incidencias...', ok: 'Importación terminada' },
  registrarCabecera: { think: 'Guardando la incidencia...', ok: 'Incidencia registrada. Buen trabajo' },
  iniciarAtencion: { think: 'Iniciando atención...', ok: 'Incidencia en proceso' },
  reabrirIncidencia: { think: 'Reabriendo incidencia...', ok: 'Incidencia reabierta' },
  anularIncidencia: { think: 'Anulando incidencia...', ok: 'Incidencia anulada' },
  asignarResponsable: { think: 'Asignando responsable...', ok: 'Responsable asignado' },
  agregarComentario: { think: 'Guardando comentario...', ok: 'Comentario agregado' },
  guardarAsignacion: { think: 'Guardando asignación...', ok: 'Asignación guardada' }
}

function cleanError(error) {
  const text = String(error?.message || error || 'Algo salió mal')
    .replace(/^Error invoking remote method '[^']+':\s*/, '')
    .replace(/^Error:\s*/, '')
  return text.length > 90 ? `${text.slice(0, 87)}...` : text
}

export const useMascotStore = defineStore('mascot', {
  state: () => ({
    mood: 'work',
    message: '',
    seq: 0,
    pending: 0,
    greetCount: 0,
    lastPhrase: '',
    _timer: null,
    _wired: false
  }),
  actions: {
    say(mood, message, duration = 4000) {
      clearTimeout(this._timer)
      this.mood = mood
      this.message = message
      this.seq++
      if (mood !== 'work' && mood !== 'think') {
        this._timer = setTimeout(() => this.backToWork(), duration)
      }
    },
    backToWork() {
      if (this.pending > 0) return
      this.say('work', '')
    },
    greet() {
      const user = useAuthStore().usuario
      // El primer clic saluda; luego una frase corta al azar sin repetir la anterior.
      const phrases = [
        '¡Hola!', '¿Qué tal?', 'Aquí ando', 'Todo en orden', 'Bien ajustado',
        'A la orden', 'Un cafecito...', 'Sin fallas', 'Firme aquí', '¡Vamos!',
        'Revisando...', 'Todo bajo control', '¿Otro PICK?', 'Cero tuercas sueltas',
        'Dale nomás', 'Aquí estoy', 'Enroscado y listo', 'Buen trabajo'
      ]
      let text
      if (this.greetCount === 0) text = user ? `Hola, ${user}` : '¡Hola!'
      else {
        do { text = phrases[Math.floor(Math.random() * phrases.length)] } while (text === this.lastPhrase)
      }
      this.greetCount++
      this.lastPhrase = text
      this.say('hola', text, 2500)
    },
    // Escucha las acciones de los stores; se llama una sola vez.
    wire() {
      if (this._wired) return
      this._wired = true
      const watch = (store, map) => store.$onAction(({ name, after, onError }) => {
        const cfg = map[name]
        if (!cfg) return
        this.pending++
        this.say('think', cfg.think)
        after(() => {
          this.pending = Math.max(0, this.pending - 1)
          if (this.pending > 0) return
          if (cfg.ok) this.say('ok', cfg.ok)
          else this.backToWork()
        })
        onError(error => {
          this.pending = Math.max(0, this.pending - 1)
          this.say('err', cleanError(error), 6000)
        })
      })
      watch(useOdooStore(), ODOO_ACTIONS)
      watch(useIncidentStore(), INCIDENT_ACTIONS)
    }
  }
})
