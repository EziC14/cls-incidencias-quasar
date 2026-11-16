<template>
  <div class="incidence-list-page">
    <div v-if="pageLoading" class="absolute-full flex flex-center bg-white" style="z-index: 9999">
      <div class="text-center">
        <q-spinner color="primary" size="64px" />
        <div class="text-primary text-weight-medium q-mt-md">Cargando incidencias...</div>
      </div>
    </div>

    <template v-if="!pageLoading">
      <div class="q-pa-lg list-shell">

        <!-- Header -->
        <div class="row items-center list-heading">
          <div>
            <div class="text-h5 text-weight-bold">Incidencias Corporativas</div>
            <div class="text-caption text-grey-7">Listado y búsqueda de incidencias</div>
          </div>
          <q-space />
          <q-btn
            v-if="auth.isAdmin && selected.length > 0"
            label="Asignar"
            color="primary"
            unelevated
            icon="mdi-account-plus"
            @click="asignarSelected"
            style="border-radius: 8px"
            no-caps
            class="header-primary-action"
          />
          <q-btn
            v-if="auth.isAdmin && selected.length > 0"
            label="Anular"
            color="negative"
            outline
            icon="mdi-cancel"
            @click="anularSelected"
            style="border-radius: 8px"
            no-caps
            class="header-danger-action"
          />
          <q-btn
            v-if="auth.isAdmin && incidencias.length > 0"
            label="Exportar"
            icon="mdi-file-export"
            outline
            no-caps
            class="header-secondary-action"
            :loading="exportando"
            @click="exportar"
          />
          <q-btn
            v-if="auth.isAdmin"
            label="Importar Excel"
            icon="mdi-file-excel"
            outline
            no-caps
            class="header-secondary-action"
            @click="openImport"
          />
        </div>

        <!-- Filtros -->
        <q-card flat bordered class="filter-card">
          <q-card-section class="filter-body">
            <div class="filter-indicator">
              <q-btn v-if="tieneFiltros" flat round dense icon="mdi-filter-remove-outline" class="clear-filter" aria-label="Limpiar filtros" @click="limpiarFiltros"><q-tooltip>Limpiar filtros</q-tooltip></q-btn>
              <q-icon v-else name="mdi-filter-outline" /><q-tooltip>Filtros de búsqueda</q-tooltip>
            </div>
            <div class="filter-row">
              <q-select v-model="filtros.origin" :options="['SPEED','ODOO']" label="Origen (todos)" clearable outlined dense class="col-4" @update:model-value="buscar" />
              <q-select v-model="filtros.stage" :options="stageOptions" option-value="value" option-label="label" emit-value map-options label="Etapa (todas)" clearable outlined dense class="col-4" @update:model-value="buscar" />
              <q-input v-model="filtros.pick" label="PICK Odoo, ej. 03/PICK/00005" clearable outlined dense class="col-8" @keyup.enter="buscar" />
            </div>
            <div class="filter-row">
              <q-input
                v-model="filtros.nroIncd"
                label="Nro Incidencia"
                outlined dense class="col-2"
                hide-bottom
                @keyup.enter="buscar"
              />
              <q-select
                v-model="filtros.estado"
                :options="estados"
                option-value="value"
                option-label="label"
                label="Estado"
                outlined dense class="col-2"
                clearable hide-bottom
                emit-value map-options
                @update:model-value="buscar"
              />
              <q-select
                v-model="filtros.responsable"
                :options="responsableOptions"
                label="Responsable"
                outlined dense class="col-3"
                clearable hide-bottom
                @update:model-value="buscar"
              />
              <div class="search-filter-action">
                <q-btn
                  color="primary" icon="mdi-magnify" unelevated
                  @click="buscar" :loading="buscando"
                  class="full-width search-filter-btn"
                />
              </div>
              <div class="advanced-filter-action">
                <q-btn
                  label="Más filtros" outline icon="mdi-tune-variant"
                  @click="showFiltros = true"
                  class="full-width advanced-filter-btn" no-caps
                />
              </div>
            </div>
          </q-card-section>
        </q-card>

        <!-- Dialog filtros avanzados -->
        <q-dialog v-model="showFiltros" persistent>
          <q-card class="advanced-filter-dialog">
            <q-card-section class="advanced-filter-header" style="cursor: move" @mousedown.prevent="onHeaderMouseDown">
              <div class="row items-center">
                <div class="advanced-filter-icon"><q-icon name="mdi-tune-variant" size="20px" /></div>
                <div>
                  <div class="text-weight-bold">Más filtros</div>
                  <div class="advanced-filter-subtitle">Completa solo los datos que necesites para buscar</div>
                </div>
                <q-space />
                <q-btn flat round dense icon="mdi-close" v-close-popup aria-label="Cerrar" />
              </div>
            </q-card-section>
            <q-card-section class="advanced-filter-content">
              <section class="filter-section general-filter-section">
                <div class="filter-section-heading"><q-icon name="mdi-card-account-details-outline" /><span>Datos de la incidencia</span></div>
                <div class="advanced-fields-grid general-fields">
                  <q-input v-model="filtros.codVend" label="Cód. vendedor" outlined dense hide-bottom />
                  <q-input v-model="filtros.codCli" label="Cód. cliente" outlined dense hide-bottom />
                  <q-select class="wide-field" v-model="filtros.tipoInc" :options="store.tipos" option-value="IDTIPO" option-label="DESCTIPO" label="Tipo de incidencia" outlined dense clearable hide-bottom emit-value map-options />
                  <q-select v-model="filtros.usuario" :options="store.usuarios" label="Creada por" outlined dense clearable hide-bottom />
                  <q-select v-model="filtros.usuarioCierre" :options="store.usuariosCierre" label="Cerrada por" outlined dense clearable hide-bottom />
                </div>
              </section>
              <section class="filter-section date-filter-section">
                <div class="filter-section-heading"><q-icon name="mdi-calendar-range" /><span>Fecha de incidencia</span></div>
                <div class="advanced-fields-grid date-fields">
                  <q-input v-model="filtros.desde" label="Desde" outlined dense type="date" hide-bottom />
                  <q-input v-model="filtros.hasta" label="Hasta" outlined dense type="date" hide-bottom />
                </div>
              </section>
              <section class="filter-section document-filter-section">
                <div class="filter-section-heading"><q-icon name="mdi-file-document-multiple-outline" /><span>Documentos relacionados</span><span class="section-help">SPEED y Odoo</span></div>
                <div class="advanced-fields-grid document-fields">
                  <q-input v-model="filtros.guia" label="Nro. guía" outlined dense hide-bottom />
                  <q-input v-model="filtros.oc" label="Orden de compra" outlined dense hide-bottom />
                  <q-input v-model="filtros.factura" label="Nro. factura" outlined dense hide-bottom />
                </div>
              </section>
              <section v-if="filtros.origin !== 'ODOO'" class="filter-section speed-filter-section">
                <div class="filter-section-heading"><q-icon name="mdi-receipt-text-outline" /><span>Pedido de SPEED</span><span class="section-help">Solo SPEED</span></div>
                <div class="advanced-fields-grid speed-fields">
                  <q-input v-model="filtros.pedidoSerie" label="Serie del pedido" outlined dense hide-bottom />
                  <q-input v-model="filtros.pedidoNro" label="Número del pedido" outlined dense hide-bottom />
                </div>
              </section>
              <div v-else class="odoo-filter-note"><q-icon name="mdi-information-outline" size="18px" /><span>El PICK de Odoo se busca desde la barra principal.</span></div>
            </q-card-section>
            <q-card-section class="advanced-filter-footer">
              <q-space />
              <div class="advanced-filter-actions">
                <q-btn label="Cancelar" flat no-caps class="filter-cancel-btn" v-close-popup />
                <q-btn label="Aplicar" no-caps unelevated class="filter-apply-btn" @click="aplicarFiltros" />
              </div>
            </q-card-section>
          </q-card>
        </q-dialog>

        <!-- Resultados -->
        <div>
          <div class="result-summary">
            <div>
              <q-icon name="mdi-format-list-bulleted" size="18px" class="q-mr-sm" />
              {{ total }} incidencias
            </div>
          </div>

          <div v-if="!incidencias.length && !buscando" class="text-center text-grey-4 q-py-xl">
            <q-icon name="mdi-inbox" size="56px" />
            <div class="q-mt-sm text-body2">No se encontraron incidencias</div>
          </div>

          <q-card
            v-for="inc in incidencias"
            :key="inc.ID"
            class="q-mb-sm inc-card cursor-pointer"
            flat
            @click="abrirDetalle(inc)"
          >
            <q-card-section class="incident-card-header">
              <q-checkbox class="row-select" :model-value="selected.includes(inc.ID)" @click.stop @update:model-value="toggleSelection(inc.ID)" dense />
              <div class="incident-header-icon"><q-icon name="mdi-clipboard-text-outline" /></div>
              <div class="incident-identity"><div><strong>INCD-{{ String(inc.ID).padStart(5, '0') }}</strong><q-badge class="origin-label" :class="inc.ORIGIN === 'ODOO' ? 'origin-odoo' : 'origin-speed'">{{ inc.ORIGIN || 'SPEED' }}</q-badge><q-badge v-if="inc.ORIGIN==='ODOO'" class="stage-label" :class="inc.STAGE==='PREENTREGA'?'stage-pre':'stage-post'">{{ inc.STAGE==='PREENTREGA'?'Preentrega':'Postentrega' }}</q-badge></div><small>Creó {{ inc.USUARIOCREA || '—' }}</small></div>
              <q-space />
              <q-badge class="status-badge" rounded :color="getEstadoColor(inc.ESTADOINCD)">{{ getEstadoLabel(inc.ESTADOINCD) }}</q-badge>
              <q-icon name="mdi-chevron-right" class="incident-chevron" />
            </q-card-section>
            <q-card-section class="incidence-row">
              <div class="incident-client incident-field"><span class="field-label">Cliente / documento</span><strong>{{ inc.CLINOM || 'Sin cliente' }}</strong><span v-if="inc.ORIGIN === 'ODOO'">{{ inc.PICK_NAME || 'PICK no disponible' }}</span><span v-else>Pedido {{ inc.PHPVTA }}-{{ inc.PHNUME }}</span></div>
              <div class="incident-type incident-field"><span class="field-label">Tipo</span><span>{{ inc.DESCTIPO || inc.TIPINCD || '—' }}</span></div>
              <div class="incident-owner incident-field"><span class="field-label">Responsable</span><div><q-icon :name="inc.USRENC ? 'mdi-account-check-outline' : 'mdi-account-off-outline'" /><span>{{ inc.USRENC || 'Sin responsable' }}</span></div></div>
              <div class="incident-date incident-field"><span class="field-label">Fecha</span><strong>{{ fmtFecha(inc.FECHAINCID) }}</strong><span>Registro {{ fmtFecha(inc.FECHACREA) }}</span></div>
              <div class="incident-amount incident-field"><span class="field-label">Monto</span><strong v-if="inc.MONTDEV">{{ String(inc.MONEDA).trim() === '1' ? 'USD' : 'S/' }} {{ Number(inc.MONTDEV).toLocaleString('es-PE', { minimumFractionDigits: 2 }) }}</strong><span v-else>—</span></div>
            </q-card-section>
          </q-card>

          <!-- Paginación -->
          <div v-if="totalPaginas > 1" class="row justify-center items-center q-py-md">
            <q-pagination
              v-model="paginaActual"
              :max="totalPaginas"
              :max-pages="7"
              boundary-numbers
              direction-links
              color="primary"
              @update:model-value="cambiarPagina"
            />
            <div class="text-caption text-grey-6 q-ml-md">
              {{ paginaActual }} / {{ totalPaginas }}
            </div>
          </div>
        </div>

      </div>
    </template>
  </div>

  <!-- Asignar responsable dialog -->
  <q-dialog v-model="showAsignar" persistent>
    <q-card style="min-width: 400px; border-radius: 14px">
      <q-card-section class="bg-primary text-white q-py-sm" style="border-radius: 14px 14px 0 0; cursor: move" @mousedown.prevent="onHeaderMouseDown">
        <div class="row items-center">
          <q-icon name="mdi-account-edit" size="sm" class="q-mr-sm" />
          <span class="text-weight-bold">Asignar Responsable</span>
          <q-space />
          <q-btn flat dense icon="mdi-close" v-close-popup />
        </div>
      </q-card-section>
      <q-card-section class="q-pt-md">
        <div class="text-body2 q-mb-md">Asignar responsable a {{ selected.length }} incidencia(s):</div>
        <q-select v-model="asignarUsuario" :options="store.usuarios" label="Responsable" outlined dense autofocus hide-bottom />
      </q-card-section>
      <q-card-section class="bg-grey-2 q-py-sm" style="border-radius: 0 0 14px 14px">
        <div class="row justify-end q-gutter-sm">
          <q-btn label="Cancelar" flat v-close-popup style="border-radius: 8px" no-caps />
          <q-btn label="Asignar" color="primary" unelevated :loading="asignando" @click="executeAsignar" style="border-radius: 8px" no-caps />
        </div>
      </q-card-section>
    </q-card>
  </q-dialog>

  <!-- Anular dialog -->
  <q-dialog v-model="showAnular" persistent>
    <q-card style="min-width: 400px; border-radius: 14px">
      <q-card-section class="bg-negative text-white q-py-sm" style="border-radius: 14px 14px 0 0; cursor: move" @mousedown.prevent="onHeaderMouseDown">
        <div class="row items-center">
          <q-icon name="mdi-cancel" size="sm" class="q-mr-sm" />
          <span class="text-weight-bold">Anular Incidencia(s)</span>
          <q-space />
          <q-btn flat dense icon="mdi-close" v-close-popup />
        </div>
      </q-card-section>
      <q-card-section class="q-pt-md">
        <div class="text-body2 q-mb-md">¿Anular {{ selectedAnular.length }} incidencia(s)?</div>
        <div>
          <div class="text-caption text-grey-7 q-mb-xs">Motivo de anulación</div>
          <q-input v-model="anularMotivo" outlined type="textarea" rows="2" dense hide-bottom placeholder="Opcional" />
        </div>
      </q-card-section>
      <q-card-section class="bg-grey-2 q-py-sm" style="border-radius: 0 0 14px 14px">
        <div class="row justify-end q-gutter-sm">
          <q-btn label="Cancelar" flat v-close-popup style="border-radius: 8px" no-caps />
          <q-btn label="Anular" color="negative" unelevated :loading="anulando" @click="executeAnular" style="border-radius: 8px" no-caps />
        </div>
      </q-card-section>
    </q-card>
  </q-dialog>

  <!-- Importar Excel dialog -->
  <q-dialog v-model="showImport" persistent>
    <q-card class="import-dialog">
      <q-card-section class="import-header" @mousedown.prevent="onHeaderMouseDown">
        <div class="import-header-icon"><q-icon name="mdi-file-excel-outline" /></div>
        <div><div class="import-title">Importar incidencias ODOO</div><div class="import-subtitle">Carga varias incidencias desde un archivo Excel.</div></div>
        <q-space /><q-btn flat round dense icon="mdi-close" v-close-popup @click="resetImport" />
      </q-card-section>

      <q-card-section v-if="!importRunning && !importResult" class="import-content">
        <div class="import-step template-step">
          <div class="step-indicator">1</div>
          <div class="step-copy"><strong>Descargue el formato</strong><span>Incluye las columnas y una hoja con instrucciones.</span></div>
          <q-btn outline no-caps icon="mdi-download" label="Descargar formato" class="template-download-btn" @click="descargarFormatoImportacion" />
        </div>
        <div class="import-step fields-step">
          <div class="step-indicator">2</div>
          <div class="step-copy"><strong>Complete una fila por incidencia</strong><span>El sistema agregará todos los productos entregados del PICK.</span></div>
        </div>
        <div class="import-columns">
          <div><strong>Obligatorias</strong><span>PICK · TIPO_INCIDENCIA · RESPONSABLE · MOTIVO</span></div>
          <div><strong>Opcionales</strong><span>CONTACTO · TELEFONO · CORREO · DIRECCION</span></div>
        </div>
        <div class="import-step file-step">
          <div class="step-indicator">3</div>
          <div class="step-copy"><strong>Seleccione el archivo completado</strong><span>Solo se admiten archivos con extensión .xlsx.</span></div>
        </div>
        <q-file ref="fileInput" v-model="importFile" accept=".xlsx" borderless :disable="importRunning" class="import-dropzone" :display-value="importFile?.name || 'Seleccionar archivo Excel'">
          <template #prepend><div class="import-upload-icon"><q-icon name="mdi-cloud-upload-outline" /></div></template>
          <template #append><q-icon v-if="importFile" name="mdi-check-circle" class="selected-file-icon" /></template>
          <template #hint>Haga clic para buscar el archivo</template>
        </q-file>
      </q-card-section>

      <q-card-section v-if="importRunning" class="q-px-lg q-py-lg">
        <div class="text-center q-py-md">
          <q-circular-progress :value="importProgress * 100" size="80px" :thickness="8" color="secondary" track-color="grey-2" class="q-mb-md" show-value font-size="20px">
            {{ Math.round(importProgress * 100) }}%
          </q-circular-progress>
          <div class="text-body2 text-grey-8 q-mb-xs">{{ importProcessed }} de {{ importTotal }} registros</div>
          <q-linear-progress :value="importProgress" color="secondary" size="4px" rounded class="q-mb-sm" />
          <div v-if="importCurrent" class="text-caption text-grey-5">PICK {{ importCurrent.pick }}</div>
        </div>
      </q-card-section>

      <q-card-section v-if="importResult" class="q-px-lg q-py-lg">
        <div class="text-center q-mb-md">
          <q-icon :name="importResult.err === 0 ? 'mdi-check-circle' : 'mdi-alert-circle'" :color="importResult.err === 0 ? 'positive' : 'warning'" size="56px" />
          <div class="text-h6 text-weight-bold text-grey-8 q-mt-sm">{{ importResult.ok }} registrada{{ importResult.ok !== 1 ? 's' : '' }}</div>
          <div v-if="importResult.err" class="text-body2 text-negative">{{ importResult.err }} con error{{ importResult.err !== 1 ? 'es' : '' }}</div>
        </div>

        <div v-if="importResult.errores.length" style="max-height: 160px; overflow-y: auto">
          <div v-for="(e, i) in importResult.errores" :key="i" class="q-py-xs text-caption text-negative">
            {{ e }}
          </div>
        </div>
      </q-card-section>

      <q-card-section class="import-actions">
        <div class="row justify-end q-gutter-md">
          <q-btn v-if="!importResult" label="Cancelar" flat v-close-popup @click="resetImport" no-caps class="import-cancel-btn" />
          <q-btn v-if="!importResult" label="Importar incidencias" unelevated :disabled="!importFile" :loading="importRunning" @click="executeImport" no-caps class="import-submit-btn" icon="mdi-upload" />
          <q-btn v-if="importResult" label="Cerrar" unelevated v-close-popup @click="resetImport" no-caps class="import-submit-btn" icon="mdi-check" />
        </div>
      </q-card-section>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useQuasar } from 'quasar'
import { fmtFecha } from 'src/helpers/format'
import { useIncidentStore } from 'stores/incident'
import { useAuthStore } from 'stores/auth'
import * as XLSX from 'xlsx'
import ExcelJS from 'exceljs'
import { useDraggable } from 'src/composables/useDraggable'

const $q = useQuasar()
const router = useRouter()
const store = useIncidentStore()
const auth = useAuthStore()

const POR_PAGINA = 50

const pageLoading = ref(true)
const incidencias = ref([])
const buscando = ref(false)
const showFiltros = ref(false)
const total = ref(0)
const paginaActual = ref(1)
const selected = ref([])
const showAsignar = ref(false)
const asignarUsuario = ref(null)
const asignando = ref(false)
const showAnular = ref(false)
const anularMotivo = ref('')
const anulando = ref(false)
const selectedAnular = ref([])

const totalPaginas = computed(() => Math.ceil(total.value / POR_PAGINA))

const responsableOptions = computed(() => [
  { label: '(Sin asignar)', value: '__UNASSIGNED__' },
  ...store.usuarios.map(u => ({ label: u, value: u }))
])

const STORAGE_KEY = 'inc_filtros'

function filtrosIniciales() {
  const saved = localStorage.getItem(STORAGE_KEY)
  if (saved) {
    try { return JSON.parse(saved) } catch {}
  }
  return null
}

const filtros = ref(filtrosIniciales() || {
  origin: null, stage:null, pick: '', nroIncd: '', codVend: '', codCli: '',
  tipoInc: null, estado: null, usuario: null, usuarioCierre: null, responsable: null,
  pedidoSerie: '', pedidoNro: '', guia: '', oc: '', factura: '',
  desde: '', hasta: ''
})

const estados = [
  { label: 'Pendiente',  value: '22' },
  { label: 'En Proceso', value: '34' },
  { label: 'Atendida',   value: '21' },
  { label: 'Anulada',    value: '37' },
]
const stageOptions=[{label:'Preentrega',value:'PREENTREGA'},{label:'Postentrega',value:'POSTENTREGA'}]

const tieneFiltros = computed(() =>
  filtros.value.origin || filtros.value.stage || filtros.value.pick ||
  filtros.value.nroIncd || filtros.value.codVend || filtros.value.codCli ||
  filtros.value.tipoInc || filtros.value.usuario || filtros.value.usuarioCierre || filtros.value.responsable ||
  filtros.value.pedidoSerie || filtros.value.pedidoNro ||
  filtros.value.guia || filtros.value.oc || filtros.value.factura ||
  filtros.value.desde || filtros.value.hasta
)

function getEstadoColor(estado) {
  const colors = { '22': 'orange', '34': 'teal', '21': 'green', '37': 'red' }
  return colors[estado] || 'grey'
}
function getEstadoLabel(estado) {
  const labels = { '22': 'Pendiente', '34': 'En Proceso', '21': 'Atendida', '37': 'Anulada' }
  return labels[estado] || estado
}

onMounted(async () => {
  await Promise.all([store.loadTipos(), store.loadUsuarios(), store.loadUsuariosCierre()])
  if (!localStorage.getItem(STORAGE_KEY)) {
    filtros.value.estado = { label: 'Pendiente', value: '22' }
  }
  await cargarPagina(1)
  pageLoading.value = false
})

async function cargarPagina(pagina) {
  buscando.value = true
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(filtros.value))
    const f = {
      ...filtros.value,
      estado: filtros.value.estado?.value ?? filtros.value.estado,
      responsable: filtros.value.responsable?.value ?? filtros.value.responsable,
      usuarioCierre: filtros.value.usuarioCierre?.value ?? filtros.value.usuarioCierre
    }
    if (f.desde) f.desde = f.desde.replace(/-/g, '')
    if (f.hasta) f.hasta = f.hasta.replace(/-/g, '')
    const [rows, count] = await Promise.all([
      store.listarIncidencias(f, pagina, POR_PAGINA),
      pagina === 1 ? store.contarIncidencias(f) : Promise.resolve(total.value)
    ])
    incidencias.value = rows
    if (pagina === 1) total.value = count
    paginaActual.value = pagina
  } catch (err) {
    $q.notify({ type: 'negative', message: 'Error al cargar incidencias' })
  } finally {
    buscando.value = false
  }
}

async function buscar() {
  await cargarPagina(1)
}

function cambiarPagina(pagina) {
  cargarPagina(pagina)
}

function aplicarFiltros() {
  showFiltros.value = false
  buscar()
}

function limpiarFiltros() {
  localStorage.removeItem(STORAGE_KEY)
  filtros.value = { origin: null, stage:null, pick: '', nroIncd: '', codVend: '', codCli: '', tipoInc: null, estado: null, usuario: null, usuarioCierre: null, responsable: null, pedidoSerie: '', pedidoNro: '', guia: '', oc: '', factura: '', desde: '', hasta: '' }
  showFiltros.value = false
  buscar()
}

function abrirDetalle(inc) {
  router.push(`/inc-corp/detalle/${inc.ID}`)
}

function toggleSelection(id) {
  const idx = selected.value.indexOf(id)
  if (idx === -1) selected.value.push(id)
  else selected.value.splice(idx, 1)
}

function asignarSelected() {
  const noPendientes = incidencias.value.filter(i => selected.value.includes(i.ID) && i.ESTADOINCD !== '22')
  if (noPendientes.length > 0) {
    $q.notify({ type: 'warning', message: 'Solo se puede asignar responsable a incidencias Pendiente' })
    return
  }
  showAsignar.value = true
}

function anularSelected() {
  const elegibles = incidencias.value.filter(i => selected.value.includes(i.ID) && (i.ESTADOINCD === '22' || i.ESTADOINCD === '34'))
  if (elegibles.length === 0) {
    $q.notify({ type: 'warning', message: 'Solo se puede anular incidencias Pendiente o En Proceso' })
    return
  }
  selectedAnular.value = elegibles.map(i => i.ID)
  anularMotivo.value = ''
  showAnular.value = true
}

// ── Importar Excel ──────────────────────────────────────────────────
const showImport = ref(false)
const importFile = ref(null)
const importRunning = ref(false)
const importProgress = ref(0)
const importProcessed = ref(0)
const importTotal = ref(0)
const importCurrent = ref(null)
const importResult = ref(null)

function openImport() {
  resetImport()
  showImport.value = true
}
function resetImport() {
  importFile.value = null
  importRunning.value = false
  importProgress.value = 0
  importProcessed.value = 0
  importTotal.value = 0
  importCurrent.value = null
  importResult.value = null
}

async function descargarFormatoImportacion() {
  const workbook = new ExcelJS.Workbook()
  const exampleType=String(store.tipos[0]?.IDTIPO || '1')
  workbook.creator = 'Incidencia CLS'
  workbook.created = new Date()
  const dataSheet = workbook.addWorksheet('Incidencias ODOO', { views:[{state:'frozen',ySplit:1}] })
  const headers = ['PICK','TIPO_INCIDENCIA','RESPONSABLE','MOTIVO','CONTACTO','TELEFONO','CORREO','DIRECCION']
  dataSheet.addRow(headers)
  dataSheet.columns = [
    {key:'pick',width:20},{key:'tipo',width:24},{key:'responsable',width:18},{key:'motivo',width:42},
    {key:'contacto',width:25},{key:'telefono',width:15},{key:'correo',width:28},{key:'direccion',width:38}
  ]
  const header = dataSheet.getRow(1)
  header.height = 28
  header.eachCell(cell => {
    cell.font = {bold:true,color:{argb:'FFFFFFFF'},size:10}
    cell.fill = {type:'pattern',pattern:'solid',fgColor:{argb:'FFD96F4C'}}
    cell.alignment = {vertical:'middle',horizontal:'center'}
    cell.border = {bottom:{style:'thin',color:{argb:'FFB8583B'}}}
  })
  dataSheet.addRow(['03/PICK/00102',exampleType,'ECALLE','Producto recibido con daño','María Pérez','987654321','contacto@cliente.com','Av. Principal 123'])
  const exampleRow=dataSheet.getRow(2)
  exampleRow.height=26
  exampleRow.eachCell(cell=>{
    cell.font={italic:true,color:{argb:'FF7A503F'},size:10}
    cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFFFF0E9'}}
    cell.border={bottom:{style:'thin',color:{argb:'FFE8A28B'}}}
    cell.alignment={vertical:'middle'}
  })
  exampleRow.getCell(1).note='FILA DE EJEMPLO: reemplace sus valores o elimine esta fila antes de importar.'
  dataSheet.autoFilter = {from:'A1',to:'H1'}
  for(let column=1;column<=8;column++) dataSheet.getColumn(column).numFmt='@'
  for(let row=3;row<=201;row++) {
    dataSheet.getRow(row).height=22
    dataSheet.getRow(row).eachCell({includeEmpty:true},cell=>{
      cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:row%2?'FFFBFCF9':'FFFFFFFF'}}
      cell.border={bottom:{style:'hair',color:{argb:'FFE7EBE3'}}}
      cell.alignment={vertical:'middle'}
    })
  }
  dataSheet.pageSetup = {orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0}

  const guide = workbook.addWorksheet('Instrucciones')
  guide.columns=[{width:24},{width:58},{width:28}]
  guide.mergeCells('A1:C1');guide.getCell('A1').value='Formato de importación de incidencias ODOO'
  guide.getCell('A1').font={bold:true,size:16,color:{argb:'FF2F4028'}};guide.getCell('A1').alignment={vertical:'middle'};guide.getRow(1).height=34
  guide.mergeCells('A3:C3');guide.getCell('A3').value='Registre una incidencia por fila. Reemplace o elimine la fila de ejemplo antes de importar. La aplicación agregará todos los productos entregados del PICK.'
  guide.getCell('A3').font={size:10,color:{argb:'FF687263'}};guide.getCell('A3').alignment={wrapText:true,vertical:'middle'};guide.getRow(3).height=32
  guide.addRow([])
  guide.addRow(['CAMPO','INSTRUCCIÓN','EJEMPLO'])
  const instructions=[
    ['PICK','Obligatorio. Use el documento completo con almacén y correlativo.','03/PICK/00102'],
    ['TIPO_INCIDENCIA','Obligatorio. Ingrese el código de un tipo de incidencia activo.',exampleType],
    ['RESPONSABLE','Obligatorio. Usuario que atenderá la incidencia.','ECALLE'],
    ['MOTIVO','Obligatorio. Describa el problema reportado.','Producto recibido con daño'],
    ['CONTACTO','Opcional. Nombre de la persona que reporta.','María Pérez'],
    ['TELEFONO','Opcional. Debe contener 9 dígitos.','987654321'],
    ['CORREO','Opcional. Correo del contacto.','contacto@cliente.com'],
    ['DIRECCION','Opcional. Dirección relacionada con la atención.','Av. Principal 123']
  ]
  instructions.forEach(row=>guide.addRow(row))
  const tableHeader=guide.getRow(5);tableHeader.height=26
  tableHeader.eachCell(cell=>{cell.font={bold:true,color:{argb:'FFFFFFFF'},size:10};cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF668444'}};cell.alignment={vertical:'middle'}})
  for(let row=6;row<=13;row++) guide.getRow(row).eachCell(cell=>{cell.alignment={vertical:'top',wrapText:true};cell.border={bottom:{style:'thin',color:{argb:'FFE1E6DD'}}};cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:row%2?'FFF8FAF5':'FFFFFFFF'}}})
  let next=15
  if(store.tipos.length){
    guide.getCell(`A${next}`).value='Tipos de incidencia activos';guide.getCell(`A${next}`).font={bold:true,color:{argb:'FF2F4028'}}
    next++
    guide.getCell(`A${next}`).value='CÓDIGO';guide.getCell(`B${next}`).value='DESCRIPCIÓN'
    guide.getRow(next).eachCell(cell=>{cell.font={bold:true,color:{argb:'FFFFFFFF'}};cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFD96F4C'}}})
    store.tipos.forEach(type=>guide.addRow([String(type.IDTIPO),String(type.DESCTIPO)]))
  }
  guide.views=[{state:'frozen',ySplit:5}]
  const buffer=await workbook.xlsx.writeBuffer()
  const url=URL.createObjectURL(new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}))
  const link=document.createElement('a');link.href=url;link.download='Formato_Importacion_Incidencias_ODOO.xlsx';link.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}

async function executeImport() {
  if (!importFile.value) return
  const file = importFile.value
  const reader = new FileReader()
  importRunning.value = true

  reader.onload = async (e) => {
    try {
      const data = new Uint8Array(e.target.result)
      const workbook = XLSX.read(data, { type: 'array' })
      const sheet = workbook.Sheets[workbook.SheetNames[0]]
      const json = XLSX.utils.sheet_to_json(sheet, { defval: '' })

      if (json.length === 0) {
        $q.notify({ type: 'warning', message: 'El archivo no contiene datos' })
        importRunning.value = false
        return
      }

      const headers = Object.keys(json[0])
      const esperados = ['PICK', 'TIPO_INCIDENCIA', 'RESPONSABLE', 'MOTIVO']
      const faltantes = esperados.filter(h => !headers.some(x => x.toUpperCase() === h))
      if (faltantes.length) {
        $q.notify({ type: 'negative', message: `Faltan columnas: ${faltantes.join(', ')}` })
        importRunning.value = false
        return
      }

      const rows = json.map(source => {
        const r = Object.fromEntries(Object.entries(source).map(([key,value])=>[key.trim().toUpperCase(),value]))
        return {
          pick:String(r.PICK || '').trim(),tipoIncidencia:String(r.TIPO_INCIDENCIA || '').trim(),
          responsable:String(r.RESPONSABLE || '').trim(),contacto:String(r.CONTACTO || '').trim(),
          telefono:String(r.TELEFONO || '').replace(/\D/g,''),email:String(r.CORREO || '').trim(),
          direccion:String(r.DIRECCION || '').trim(),motivo:String(r.MOTIVO || '').trim()
        }
      })

      importTotal.value = rows.length
      const result = await store.importarExcel(rows, auth.usuario, (proc, total, pick) => {
        importProcessed.value = proc
        importProgress.value = proc / total
        importCurrent.value = { pick }
      })
      importResult.value = result
      if (result.ok > 0) {
        $q.notify({ type: 'positive', message: `${result.ok} incidencia(s) importadas correctamente` })
        await cargarPagina(1)
      }
    } catch (err) {
      $q.notify({ type: 'negative', message: `Error al leer Excel: ${err.message}` })
    } finally {
      importRunning.value = false
    }
  }

  reader.readAsArrayBuffer(file)
}

// ── Exportar Excel ──────────────────────────────────────────────────
const exportando = ref(false)
const { onHeaderMouseDown } = useDraggable()

async function exportar() {
  const f = {
    ...filtros.value,
    estado: filtros.value.estado?.value ?? filtros.value.estado,
    responsable: filtros.value.responsable?.value ?? filtros.value.responsable
  }
  if (f.desde) f.desde = f.desde.replace(/-/g, '')
  if (f.hasta) f.hasta = f.hasta.replace(/-/g, '')
  exportando.value = true
  try {
    const data = await store.exportarIncidencias(f)
  const labels = { '22': 'Pendiente', '34': 'En Proceso', '21': 'Atendida', '37': 'Anulada' }
    const columns = [
      { header: 'ORIGEN', key: 'ORIGEN' },
      { header: 'N° INCIDENCIA', key: 'N° INCIDENCIA' },
      { header: 'ESTADO', key: 'ESTADO' },
      { header: 'FECHA INCIDENCIA', key: 'FECHA INCIDENCIA' },
      { header: 'TIPO DE INCIDENCIA', key: 'TIPO DE INCIDENCIA' },
      { header: 'RESPONSABLE', key: 'RESPONSABLE' },
      { header: 'USUARIO REGISTRO', key: 'USUARIO REGISTRO' },
      { header: 'CÓDIGO CLIENTE', key: 'CÓDIGO CLIENTE' },
      { header: 'CLIENTE', key: 'CLIENTE' },
      { header: 'RUC', key: 'RUC' },
      { header: 'VENDEDOR', key: 'VENDEDOR' },
      { header: 'DOCUMENTO', key: 'DOCUMENTO' },
      { header: 'OC CLIENTE', key: 'OC CLIENTE' },
      { header: 'MONEDA', key: 'MONEDA' },
      { header: 'MONTO INCIDENCIA', key: 'MONTO INCIDENCIA' },
      { header: 'MOTIVO', key: 'MOTIVO' },
      { header: 'CONTACTO', key: 'CONTACTO' },
      { header: 'TELÉFONO', key: 'TELÉFONO' },
      { header: 'CORREO', key: 'CORREO' },
      { header: 'DIRECCIÓN', key: 'DIRECCIÓN' },
      { header: 'FECHA DE CIERRE', key: 'FECHA DE CIERRE' },
      { header: 'TIPO INCIDENCIA REAL', key: 'TIPO INCIDENCIA REAL' },
      { header: 'MOTIVO DE CIERRE', key: 'MOTIVO DE CIERRE' },
      { header: 'USUARIO DE CIERRE', key: 'USUARIO DE CIERRE' }
    ]

    const wb = new ExcelJS.Workbook()
    wb.creator = 'Módulo Incidencias'
    const ws = wb.addWorksheet('Incidencias')

    ws.columns = columns.map(c => ({
      header: c.header,
      key: c.key,
      width: ['CLIENTE','MOTIVO','MOTIVO DE CIERRE','DIRECCIÓN'].includes(c.key) ? 38 : ['CORREO','TIPO DE INCIDENCIA','TIPO INCIDENCIA REAL'].includes(c.key) ? 25 : ['DOCUMENTO','OC CLIENTE'].includes(c.key) ? 20 : ['FECHA INCIDENCIA','FECHA DE CIERRE'].includes(c.key) ? 18 : 16
    }))

    const headerRow = ws.getRow(1)
    headerRow.height = 30
    headerRow.eachCell(cell => {
      cell.font = { name: 'Calibri', bold: true, color: { argb: 'FFFFFFFF' }, size: 10 }
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF58773B' } }
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFB0B0B0' } },
        bottom: { style: 'thin', color: { argb: 'FFB0B0B0' } },
        left: { style: 'thin', color: { argb: 'FFB0B0B0' } },
        right: { style: 'thin', color: { argb: 'FFB0B0B0' } }
      }
    })

    const exportDate = value => {
      const s=String(value || '').replace(/\D/g,'')
      return s.length===8 ? `${s.slice(6,8)}/${s.slice(4,6)}/${s.slice(0,4)}` : ''
    }
    data.forEach((r, i) => {
      const origin=r.ORIGIN || 'SPEED'
      const currency=String(r.MONEDA)==='1' ? 'USD' : 'PEN'
      const rowData = {
        'ORIGEN': origin,
        'N° INCIDENCIA': `INCD-${String(r.ID).padStart(5, '0')}`,
        'ESTADO': labels[r.ESTADOINCD] || r.ESTADOINCD,
        'FECHA INCIDENCIA': exportDate(r.FECHAINCID),
        'TIPO DE INCIDENCIA': r.DESCTIPO || '',
        'RESPONSABLE': r.USRENC || '',
        'USUARIO REGISTRO': r.USUARIOCREA || '',
        'CÓDIGO CLIENTE': r.CODCLI || '',
        'CLIENTE': r.CLINOM || '',
        'RUC': r.CUSTOMER_RUC || '',
        'VENDEDOR': r.AGENOM || '',
        'DOCUMENTO': origin==='ODOO' ? (r.PICK_NAME || '') : [r.PHPVTA,r.PHNUME].filter(v=>v!==null&&v!==undefined&&v!=='').join('-'),
        'OC CLIENTE': r.OC_NAME || '',
        'MONEDA': currency,
        'MONTO INCIDENCIA': Number(r.MONTDEV || 0),
        'MOTIVO': r.COMENTARIO || '',
        'CONTACTO': r.NOMCONTACTO || '',
        'TELÉFONO': r.NUMTLFO || '',
        'CORREO': r.EMAILCONT || '',
        'DIRECCIÓN': r.DIRECCONT || '',
        'FECHA DE CIERRE': exportDate(r.FECHCIERRE),
        'TIPO INCIDENCIA REAL': r.DESCTIPOCIERRE || '',
        'MOTIVO DE CIERRE': r.MOTCIERRE || '',
        'USUARIO DE CIERRE': r.USUCIERRE || ''
      }
      const row = ws.addRow(rowData)
      row.height = 22
      const bgColor = origin==='ODOO' ? (i%2===0?'FFFFFAF7':'FFFFF3ED') : (i%2===0?'FFFFFFFF':'FFF6F9F2')
      row.eachCell(cell => {
        cell.font = { name: 'Calibri', size: 9 }
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgColor } }
        cell.alignment = { vertical: 'middle', wrapText: true }
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFE0E0E0' } },
          bottom: { style: 'thin', color: { argb: 'FFE0E0E0' } },
          left: { style: 'thin', color: { argb: 'FFE0E0E0' } },
          right: { style: 'thin', color: { argb: 'FFE0E0E0' } }
        }
      })
      row.getCell('MONTO INCIDENCIA').numFmt = `${currency} #,##0.00`
      const originCell=row.getCell('ORIGEN')
      originCell.font={name:'Calibri',size:9,bold:true,color:{argb:'FFFFFFFF'}}
      originCell.fill={type:'pattern',pattern:'solid',fgColor:{argb:origin==='ODOO'?'FFD96F4C':'FF668444'}}
      originCell.alignment={horizontal:'center',vertical:'middle'}
    })

    ws.views=[{state:'frozen',ySplit:1,xSplit:2}]
    ws.autoFilter={from:'A1',to:`${ws.getColumn(columns.length).letter}1`}
    ws.pageSetup={orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0}

    const buf = await wb.xlsx.writeBuffer()
    const blob = new Blob([buf], { type: 'application/octet-stream' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `Incidencias_${new Date().toISOString().slice(0,10)}.xlsx`
    a.click()
    setTimeout(()=>URL.revokeObjectURL(url),1000)

    const incs = new Set(data.map(r => r.ID)).size
    $q.notify({ type: 'positive', message: `${incs} incidencia(s) exportadas` })
  } catch (err) {
    $q.notify({ type: 'negative', message: `Error al exportar: ${err.message}` })
  } finally {
    exportando.value = false
  }
}

async function executeAsignar() {
  if (!asignarUsuario.value) {
    $q.notify({ type: 'warning', message: 'Seleccione un responsable' })
    return
  }
  asignando.value = true
  try {
    for (const id of selected.value) {
      await store.asignarResponsable(id, asignarUsuario.value, auth.usuario)
    }
    $q.notify({ type: 'positive', message: `Responsable asignado a ${selected.value.length} incidencia(s)` })
    selected.value = []
    showAsignar.value = false
    asignarUsuario.value = null
    await cargarPagina(paginaActual.value)
  } catch (err) {
    $q.notify({ type: 'negative', message: 'Error al asignar responsable' })
  } finally {
    asignando.value = false
  }
}

async function executeAnular() {
  anulando.value = true
  try {
    for (const id of selectedAnular.value) {
      await store.anularIncidencia(id, auth.usuario, anularMotivo.value)
    }
    $q.notify({ type: 'positive', message: `${selectedAnular.value.length} incidencia(s) anulada(s)` })
    selected.value = []
    showAnular.value = false
    anularMotivo.value = ''
    await cargarPagina(paginaActual.value)
  } catch (err) {
    $q.notify({ type: 'negative', message: 'Error al anular incidencias' })
  } finally {
    anulando.value = false
  }
}
</script>

<style scoped>
.incidence-list-page { position:relative; min-height:calc(100vh - 70px); background:linear-gradient(180deg,#f8f9f3 0,#f5f7ef 100%); }
.list-shell { container-type:inline-size; box-sizing:border-box; width:100%; max-width:1480px; min-width:0; margin:0 auto; }
.list-heading { min-height:52px; gap:8px; margin-bottom:16px; flex-wrap:wrap; }
.list-heading .text-h5 { color:#283622; font-size:24px; letter-spacing:-.45px; }
.list-heading .text-caption { margin-top:2px; color:#6f796a !important; }
.list-heading :deep(.q-btn) { min-height:40px; padding:0 14px; border-radius:8px; font-size:12px; font-weight:600; }
.header-primary-action { background:#58773b !important; color:#fff !important; box-shadow:0 3px 8px rgba(69,94,46,.16); }
.header-primary-action :deep(.q-icon) { color:#fff !important; }
.header-danger-action { background:#fff !important; }
.header-secondary-action { color:#536647 !important; border-color:#aebaa5 !important; background:#fff !important; box-shadow:0 2px 7px rgba(57,75,43,.05); }
.list-heading :deep(.q-btn__content) { flex-wrap:nowrap; gap:6px; white-space:nowrap; }
.filter-card { max-width:100%; margin-bottom:16px; border:1px solid #dbe3d5; border-left:4px solid #688548; border-radius:12px; overflow:hidden; background:#fff; box-shadow:0 5px 16px rgba(57,75,43,.07); }
.clear-filter { color:#657855; }
.filter-body { display:grid; grid-template-columns:36px 128px 140px minmax(180px,1.4fr) 120px 150px minmax(150px,1fr) 46px 132px; align-items:center; gap:8px; padding:10px 12px; }
.filter-indicator { display:grid; place-items:center; width:36px; height:40px; color:#536f34; background:#eaf0dc; border-radius:9px; font-size:20px; }
.filter-indicator .q-btn { width:36px; height:40px; }
.filter-row { display:contents; }
.filter-body :deep(.col-2),.filter-body :deep(.col-3),.filter-body :deep(.col-4),.filter-body :deep(.col-8) { width:auto; max-width:none; padding:0; }
.filter-body :deep(.q-field__control),.filter-body :deep(.q-field__marginal) { height:38px; min-height:38px; }
.search-filter-btn { height:40px; min-height:40px; border-radius:8px; color:#fff !important; background:#58773b !important; box-shadow:0 3px 8px rgba(69,94,46,.16); }
.search-filter-btn :deep(.q-icon) { color:#fff !important; }
.advanced-filter-btn { height:40px; min-height:40px; color:#526a3f; border-color:#aebba4; border-radius:8px; background:#fff; }
.advanced-filter-btn :deep(.q-btn__content) { flex-wrap:nowrap; gap:6px; line-height:1; white-space:nowrap; }
.advanced-filter-dialog { width:min(880px,calc(100vw - 40px)); max-width:880px; border-radius:14px; overflow:hidden; }
.advanced-filter-header { padding:18px 24px; color:#26351f; background:#fff; border-bottom:1px solid #dfe6d9; border-left:4px solid #688548; }
.advanced-filter-icon { width:36px; height:36px; display:grid; place-items:center; margin-right:12px; color:#536f34; background:#eaf0dc; border-radius:10px; }
.advanced-filter-subtitle { margin-top:1px; color:#75816f; font-size:12px; font-weight:400; }
.advanced-filter-content { padding:24px; display:grid; grid-template-columns:1fr 1fr; gap:24px 28px; }
.filter-section { display:grid; align-content:start; gap:12px; }
.general-filter-section,.document-filter-section { grid-column:1/-1; }
.filter-section-heading { display:flex; align-items:center; gap:7px; color:#35452d; font-size:13px; font-weight:700; }
.filter-section-heading .q-icon { color:#708562; font-size:18px; }
.section-help { margin-left:4px; color:#8a9485; font-size:11px; font-weight:500; }
.advanced-fields-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; }
.general-fields { grid-template-columns:repeat(4,minmax(0,1fr)); }
.general-fields .wide-field { grid-column:span 2; }
.general-fields > :nth-child(4),.general-fields > :nth-child(5) { grid-column:span 2; }
.document-fields { grid-template-columns:repeat(3,minmax(0,1fr)); }
.date-fields,.speed-fields { grid-template-columns:repeat(2,minmax(0,1fr)); }
.odoo-filter-note { display:flex; align-items:center; gap:8px; padding:10px 12px; color:#63705d; background:#f6f8f4; border:1px solid #e0e6dc; border-radius:8px; font-size:12px; }
.advanced-filter-footer { min-height:68px; padding:12px 24px; display:flex; align-items:center; border-top:1px solid #dfe6d8; background:#f7f9f3; }
.advanced-filter-actions { display:flex; align-items:center; gap:8px; }
.filter-cancel-btn { min-width:88px; height:38px; color:#687263; }
.filter-apply-btn { min-width:108px; height:38px; color:#fff; background:#58773b; border-radius:7px; }
.result-summary { display:flex; align-items:center; min-height:36px; padding:0 10px; color:#526946; font-size:12px; font-weight:600; }
.result-summary .q-icon { color:#6d8b4e; }
.import-dialog {
  width:560px;
  max-width:calc(100vw - 32px);
  border-radius:12px!important;
  overflow:hidden;
  color:#2c382e;
  background:#fff;
  box-shadow:0 18px 48px rgba(43,60,36,.18);
}
.import-header{display:flex;align-items:center;gap:10px;min-height:60px;padding:10px 14px;border-bottom:1px solid #dfe6d9;border-left:4px solid #d96f4c;background:#fff;cursor:move}
.import-header-icon{display:grid;place-items:center;width:34px;height:34px;flex:0 0 34px;border-radius:9px;color:#b8583b;background:#fff0e9;font-size:19px}.import-title{font-size:15px;font-weight:700}.import-subtitle{margin-top:2px;color:#7d8777;font-size:10px}
.import-content{display:grid;gap:11px;padding:16px}.import-step{display:flex;align-items:center;gap:10px}.step-indicator{display:grid;place-items:center;width:26px;height:26px;flex:0 0 26px;border-radius:8px;color:#b8583b;background:#fff0e9;font-size:11px;font-weight:700}.step-copy{min-width:0;flex:1}.step-copy strong,.step-copy span{display:block}.step-copy strong{color:#354438;font-size:12px}.step-copy span{margin-top:2px;color:#7d8777;font-size:10px}.template-step{padding-bottom:11px;border-bottom:1px solid #edf0e9}.template-download-btn{min-height:36px;color:#b8583b;border-radius:7px;font-size:11px}.fields-step{margin-top:1px}.file-step{margin-top:2px}
.import-columns { display:grid; gap:7px; margin-left:36px; padding:10px 12px; border:1px solid #e0e6dc; border-radius:9px; background:#fafbf8; }
.import-columns > div { display:grid; grid-template-columns:90px minmax(0,1fr); gap:8px; align-items:start; }
.import-columns strong { color:#526946; font-size:10px; }
.import-columns span { color:#737e70; font-size:10px; line-height:1.45; }
.import-dropzone{min-height:66px;margin-left:36px;padding:7px 12px;border:2px dashed #dcc1b7;border-radius:9px;background:#fff;transition:.18s ease}.import-dropzone:hover{border-color:#d96f4c;background:#fffaf7}.import-dropzone :deep(.q-field__control),.import-dropzone :deep(.q-field__marginal){min-height:50px;height:50px}.import-dropzone :deep(.q-field__native){color:#704a3f;font-size:11px;font-weight:600}.import-upload-icon{display:grid;place-items:center;width:36px;height:36px;border-radius:9px;color:#b8583b;background:#fff0e9;font-size:21px}.selected-file-icon{color:#668444}.import-actions{padding:10px 16px;background:#fff;border-top:1px solid #e4e9df}.import-cancel-btn{min-width:88px;min-height:38px;color:#687263;border-radius:7px}.import-submit-btn{min-width:160px;min-height:38px;color:#fff;background:#58773b;border-radius:7px}
@media(max-width:599px){.template-step{align-items:flex-start;flex-wrap:wrap}.template-download-btn{width:calc(100% - 36px);margin-left:36px}.import-columns,.import-dropzone{margin-left:0}.import-actions .q-btn{flex:1}}
.inc-card {
  margin-bottom:8px;
  border-radius:11px !important;
  border:1px solid #dde5d7 !important;
  border-left:4px solid #668444 !important;
  background:#fff;
  box-shadow:0 3px 10px rgba(57,75,43,.045);
  transition:transform .15s ease,box-shadow .15s ease,border-color .15s ease;
}
.inc-card:has(.origin-odoo) { border-left-color:#d96f4c !important; }
.inc-card:hover {
  border-color:#aebd9e !important;
  box-shadow:0 7px 18px rgba(55,76,42,.10);
  transform:translateY(-1px);
}
.inc-card:has(.q-checkbox__inner--truthy) { border-color:#aac66a !important; background:#f8fbef; }
.inc-card:has(.origin-odoo):has(.q-checkbox__inner--truthy) { border-color:#e8a28b !important; border-left-color:#d96f4c !important; background:#fff6f2; }
.incident-card-header { min-height:54px; display:flex; align-items:center; gap:10px; padding:8px 12px; border-bottom:1px solid #dfe6d9; background:#fff; }
.incident-header-icon { display:grid; place-items:center; flex:0 0 32px; width:32px; height:32px; border-radius:9px; color:#536f34; background:#eaf0dc; font-size:18px; }
.inc-card:has(.origin-odoo) .incident-header-icon { color:#b8583b; background:#fff0e9; }
.incident-identity { min-width:0; }
.incident-identity > div { display:flex; align-items:center; gap:8px; }
.incident-identity strong { color:#2f3e2f; font-size:13px; letter-spacing:.1px; }
.incident-identity small { display:block; margin-top:2px; color:#879181; font-size:9px; }
.status-badge { min-width:78px; justify-content:center; padding:5px 8px; font-size:10px; }
.incident-chevron { color:#879181; font-size:20px; }
.incidence-row { min-height:72px; display:grid; grid-template-columns:minmax(250px,2fr) minmax(140px,1fr) minmax(145px,1fr) 115px 120px; gap:18px; align-items:start; padding:12px 16px 14px; }
.incident-field { min-width:0; }
.field-label { display:block !important; margin-bottom:5px !important; color:#83907d !important; font-size:9px !important; font-weight:600; letter-spacing:.35px; text-transform:uppercase; }
.incident-client,.incident-date { min-width:0; }
.incident-client strong,.incident-client span,.incident-date strong,.incident-date span { display:block; }
.origin-label { min-width:48px; margin:0; padding:3px 7px; justify-content:center; border-radius:4px; color:#fff; font-size:9px; font-weight:700; letter-spacing:.45px; box-shadow:0 1px 2px rgba(38,51,34,.12); }
.origin-label.origin-speed { background:#668444; }
.origin-label.origin-odoo { background:#d96f4c; }
.stage-label { margin-left:5px; padding:3px 7px; border-radius:8px; font-size:9px; font-weight:700; text-transform:uppercase; }
.stage-label.stage-pre { color:#76501d; background:#f7e5b8; }
.stage-label.stage-post { color:#405b2e; background:#e5edd9; }
.incident-date span { color:#90998c; font-size:9px; }
.incident-client strong { overflow:hidden; color:#354438; font-size:12px; text-overflow:ellipsis; white-space:nowrap; }
.incident-client span { overflow:hidden; margin-top:4px; color:#758071; font-size:10px; text-overflow:ellipsis; white-space:nowrap; }
.incident-type { color:#596657; font-size:11px; line-height:1.35; }
.incident-owner { min-width:0; color:#667561; font-size:11px; }
.incident-owner > div { display:flex; align-items:center; gap:5px; }
.incident-owner .q-icon { flex-shrink:0; font-size:16px; }
.incident-owner span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.incident-date strong { color:#4b584c; font-size:11px; }
.incident-date span { margin-top:3px; }
.incident-amount { color:#3f5d2a; font-size:12px; font-variant-numeric:tabular-nums; white-space:nowrap; }
@container (max-width:1250px) { .filter-body { grid-template-columns:36px 104px 118px minmax(140px,1.4fr) 100px 120px minmax(115px,1fr) 42px 120px; gap:6px; } .incidence-row { grid-template-columns:minmax(220px,1.7fr) minmax(120px,1fr) minmax(125px,1fr) 100px 105px; gap:12px; } }
@container (max-width:850px) { .filter-body { grid-template-columns:36px repeat(2,minmax(0,1fr)); } .filter-indicator { grid-row:span 3; align-self:stretch; height:auto; } .search-filter-action,.advanced-filter-action { width:100%; } .incidence-row { grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px 18px; } .incident-client { grid-column:1/-1; } }
@media(max-width:900px) { .advanced-filter-dialog { width:calc(100vw - 20px); } .advanced-filter-header { padding:14px 16px; } .advanced-filter-content { padding:18px 16px; grid-template-columns:1fr; gap:20px; } .general-filter-section,.document-filter-section { grid-column:auto; } .advanced-fields-grid,.general-fields,.document-fields,.date-fields,.speed-fields { grid-template-columns:1fr; } .general-fields .wide-field,.general-fields > :nth-child(4),.general-fields > :nth-child(5) { grid-column:auto; } .advanced-filter-footer { padding:10px 14px; } .advanced-filter-actions { width:100%; display:grid; grid-template-columns:1fr 1fr; } .filter-cancel-btn,.filter-apply-btn { width:100%; } }
@media(max-width:800px) { .list-shell { padding:14px; } .list-heading { align-items:flex-start; gap:8px; } .filter-body { grid-template-columns:1fr; } .filter-indicator { display:none; } .incident-card-header { padding:8px 10px; } .incident-header-icon { display:none; } .incidence-row { grid-template-columns:1fr; padding:12px; } }
</style>
