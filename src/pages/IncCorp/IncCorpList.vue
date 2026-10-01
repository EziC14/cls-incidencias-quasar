<template>
  <div style="position: relative; min-height: calc(100vh - 70px)">
    <div v-if="pageLoading" class="absolute-full flex flex-center bg-white" style="z-index: 9999">
      <div class="text-center">
        <q-spinner color="primary" size="64px" />
        <div class="text-primary text-weight-medium q-mt-md">Cargando incidencias...</div>
      </div>
    </div>

    <template v-if="!pageLoading">
      <div class="q-pa-lg" style="max-width: 1400px; margin: 0 auto">

        <!-- Header -->
        <div class="row items-center q-mb-lg">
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
            class="q-mr-sm"
          />
          <q-btn
            v-if="auth.isAdmin && selected.length > 0"
            label="Anular"
            color="negative"
            unelevated
            icon="mdi-cancel"
            @click="anularSelected"
            style="border-radius: 8px"
            no-caps
            class="q-mr-sm"
          />
          <q-btn
            v-if="auth.isAdmin && incidencias.length > 0"
            label="Exportar"
            color="accent"
            icon="mdi-file-export"
            unelevated
            class="q-mr-sm"
            :loading="exportando"
            @click="exportar"
          />
          <q-btn
            v-if="auth.isAdmin"
            label="Importar Excel"
            color="secondary"
            icon="mdi-file-excel"
            unelevated
            @click="openImport"
          />
        </div>

        <!-- Filtros -->
        <q-card flat bordered class="q-mb-md">
          <q-card-section class="bg-primary text-white">
            <div class="row items-center">
              <q-icon name="mdi-filter" size="sm" class="q-mr-sm" />
              <span class="text-weight-bold">Filtros</span>
              <q-space />
              <q-btn v-if="tieneFiltros" label="Limpiar" color="white" flat dense icon="mdi-close" @click="limpiarFiltros" />
            </div>
          </q-card-section>
          <q-card-section class="q-pt-md">
            <div class="row q-col-gutter-sm q-mb-md">
              <q-select v-model="filtros.origin" :options="['SPEED','ODOO']" label="Origen (todos)" clearable outlined dense class="col-4" @update:model-value="buscar" />
              <q-input v-model="filtros.pick" label="PICK Odoo, ej. 03/PICK/00005" clearable outlined dense class="col-8" @keyup.enter="buscar" />
            </div>
            <div class="row q-col-gutter-sm items-end">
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
              <div class="col-2">
                <q-btn
                  color="primary" icon="mdi-magnify" unelevated
                  @click="buscar" :loading="buscando"
                  class="full-width" style="height: 40px"
                />
              </div>
              <div class="col-3">
                <q-btn
                  label="Filtros" color="secondary" outline icon="mdi-cog"
                  @click="showFiltros = true"
                  class="full-width" style="height: 40px"
                />
              </div>
            </div>
          </q-card-section>
        </q-card>

        <!-- Dialog filtros avanzados -->
        <q-dialog v-model="showFiltros" persistent>
          <q-card style="min-width: 600px; max-width: 700px">
            <q-card-section class="bg-primary text-white q-py-sm" style="cursor: move" @mousedown.prevent="onHeaderMouseDown">
              <div class="row items-center">
                <q-icon name="mdi-filter" size="sm" class="q-mr-sm" />
                <span class="text-weight-bold">Filtros Avanzados</span>
                <q-space />
                <q-btn flat dense icon="mdi-close" v-close-popup />
              </div>
            </q-card-section>
            <q-card-section class="q-pt-sm q-pb-md">
              <div class="row q-col-gutter-sm items-end">
                <q-input v-model="filtros.codVend" label="Cód. Vendedor" outlined dense class="col-4" hide-bottom />
                <q-input v-model="filtros.codCli" label="Cód. Cliente" outlined dense class="col-4" hide-bottom />
                <q-select v-model="filtros.tipoInc" :options="store.tipos" option-value="IDTIPO" option-label="DESCTIPO" label="Tipo" outlined dense class="col-4" clearable hide-bottom emit-value map-options />
                <q-select v-model="filtros.usuario" :options="store.usuarios" label="Usuario" outlined dense class="col-4" clearable hide-bottom />
                <q-select v-model="filtros.usuarioCierre" :options="store.usuariosCierre" label="Cerrado por" outlined dense class="col-4" clearable hide-bottom />
                <q-input v-model="filtros.desde" label="Desde" outlined dense type="date" class="col-4" hide-bottom />
                <q-input v-model="filtros.hasta" label="Hasta" outlined dense type="date" class="col-4" hide-bottom />
              </div>
              <q-separator class="q-my-md" />
              <div class="text-caption text-grey-7 q-mb-sm text-weight-medium">Pedido / Guía / OC / Factura</div>
              <div class="row q-col-gutter-sm items-end">
                <q-input v-model="filtros.pedidoSerie" label="Serie Pedido" outlined dense class="col-2" hide-bottom />
                <q-input v-model="filtros.pedidoNro" label="Nro Pedido" outlined dense class="col-2" hide-bottom />
                <q-input v-model="filtros.guia" label="Nro Guía" outlined dense class="col-3" hide-bottom />
                <q-input v-model="filtros.oc" label="OC" outlined dense class="col-2" hide-bottom />
                <q-input v-model="filtros.factura" label="Factura" outlined dense class="col-3" hide-bottom />
              </div>
            </q-card-section>
            <q-card-section class="q-py-sm bg-grey-2">
              <div class="row justify-end q-gutter-sm">
                <q-btn label="Cancelar" flat v-close-popup />
                <q-btn label="Aplicar" color="primary" unelevated @click="aplicarFiltros" />
              </div>
            </q-card-section>
          </q-card>
        </q-dialog>

        <!-- Resultados -->
        <div>
          <div class="row items-center q-mb-sm q-px-sm">
            <div class="text-subtitle2 text-grey-7">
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
            <q-card-section class="q-pa-md">
              <div class="row no-wrap">
                <div class="col-auto flex items-center q-pr-md">
                  <q-checkbox
                    :model-value="selected.includes(inc.ID)"
                    @click.stop
                    @update:model-value="toggleSelection(inc.ID)"
                    dense
                  />
                </div>
                <div class="col">
                  <div class="row items-center">
                    <span class="text-weight-bold" style="font-size: 1rem; color: #37474f">
                      INCD-{{ String(inc.ID).padStart(5, '0') }}
                    </span>
                    <q-badge :color="inc.ORIGIN === 'ODOO' ? 'purple' : 'blue-grey'" class="q-ml-sm">{{ inc.ORIGIN || 'SPEED' }}</q-badge>
                    <q-space />
                    <q-badge rounded :color="getEstadoColor(inc.ESTADOINCD)" class="q-px-sm q-py-xs text-weight-medium">
                      {{ getEstadoLabel(inc.ESTADOINCD) }}
                    </q-badge>
                  </div>
                  <div class="q-mt-xs" style="font-size: 0.95rem">
                    <span class="text-weight-bold" style="color: #EF6C00">{{ inc.CLINOM || 'Sin cliente' }}</span>
                  </div>
                  <div class="text-caption text-grey-6 q-mt-xs">
                    <template v-if="inc.ORIGIN === 'ODOO'">{{ inc.PICK_NAME }}</template>
                    <template v-else>Pedido {{ inc.PHPVTA }}-{{ inc.PHNUME }}</template>
                    <q-icon name="mdi-circle-small" size="14px" />
                    {{ inc.DESCTIPO || inc.TIPINCD }}
                    <template v-if="inc.MONTDEV">
                      <q-icon name="mdi-circle-small" size="14px" />
                      {{ String(inc.MONEDA).trim() === '1' ? 'USD' : 'S/' }} {{ Number(inc.MONTDEV).toLocaleString('es-PE', { minimumFractionDigits: 2 }) }}
                    </template>
                  </div>
                  <div class="row items-center q-mt-sm q-gutter-x-md">
                    <div class="flex items-center text-caption" style="color: #78909c">
                      <q-icon name="mdi-calendar" size="14px" class="q-mr-xs" />
                      <span class="text-weight-medium">{{ fmtFecha(inc.FECHAINCID) }}</span>
                    </div>
                    <div class="flex items-center text-caption" style="color: #90a4ae">
                      <q-icon name="mdi-calendar-plus" size="14px" class="q-mr-xs" />
                      {{ fmtFecha(inc.FECHACREA) }}
                    </div>
                    <div class="flex items-center text-caption" style="color: #90a4ae">
                      <q-icon name="mdi-account-plus" size="14px" class="q-mr-xs" />
                      {{ inc.USUARIOCREA }}
                    </div>
                    <div v-if="inc.USRENC" class="flex items-center text-caption text-weight-medium" style="color: #EF6C00">
                      <q-icon name="mdi-account-check" size="14px" class="q-mr-xs" />
                      {{ inc.USRENC }}
                    </div>
                    <div v-else class="flex items-center text-caption" style="color: #b0bec5">
                      <q-icon name="mdi-account-off" size="14px" class="q-mr-xs" />
                      Sin responsable
                    </div>
                    <div v-if="inc.USUCIERRE" class="flex items-center text-caption" style="color: #00838F">
                      <q-icon name="mdi-check-circle" size="14px" class="q-mr-xs" />
                      Cerrado por: {{ inc.USUCIERRE }}
                    </div>
                  </div>
                </div>
              </div>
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
      <q-card-section class="bg-secondary text-white q-py-md" style="cursor: move" @mousedown.prevent="onHeaderMouseDown">
        <div class="row items-center">
          <div class="col-auto q-pr-sm">
            <div class="bg-white rounded-borders flex flex-center" style="width: 36px; height: 36px">
              <q-icon name="mdi-file-excel" color="secondary" size="20px" />
            </div>
          </div>
          <div class="col">
            <div class="text-weight-bold text-body1">Importar desde Excel</div>
            <div class="text-caption text-white text-opacity-70">Carga masiva de incidencias corporativas</div>
          </div>
          <div class="col-auto">
            <q-btn flat dense icon="mdi-close" v-close-popup @click="resetImport" />
          </div>
        </div>
      </q-card-section>

      <q-card-section v-if="!importRunning && !importResult" class="q-px-lg q-py-lg">
        <div class="text-caption text-grey-6 q-mb-md">
          Columnas: SERIE, CORRELATIVO, TIPO_INCIDENCIA, FECHA_INCIDENCIA, CONTACTO, DIR_CONTACTO, TLF_CONTACTO, EMAIL_CONTACTO, MOTIVO
        </div>

        <q-file
          ref="fileInput"
          v-model="importFile"
          label="Seleccionar archivo .xlsx"
          accept=".xlsx"
          outlined
          :disable="importRunning"
          hide-bottom
        >
          <template v-slot:prepend>
            <q-icon name="mdi-file-excel" color="secondary" />
          </template>
        </q-file>
      </q-card-section>

      <q-card-section v-if="importRunning" class="q-px-lg q-py-lg">
        <div class="text-center q-py-md">
          <q-circular-progress :value="importProgress * 100" size="80px" :thickness="8" color="secondary" track-color="grey-2" class="q-mb-md" show-value font-size="20px">
            {{ Math.round(importProgress * 100) }}%
          </q-circular-progress>
          <div class="text-body2 text-grey-8 q-mb-xs">{{ importProcessed }} de {{ importTotal }} registros</div>
          <q-linear-progress :value="importProgress" color="secondary" size="4px" rounded class="q-mb-sm" />
          <div v-if="importCurrent" class="text-caption text-grey-5">Pedido {{ importCurrent.serie }}-{{ importCurrent.correlativo }}</div>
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

      <q-card-section class="bg-grey-1 q-py-md q-px-lg">
        <div class="row justify-end q-gutter-md">
          <q-btn v-if="!importResult" label="Cancelar" flat v-close-popup @click="resetImport" no-caps class="q-px-md" />
          <q-btn v-if="!importResult" label="Importar archivo" color="secondary" unelevated :disabled="!importFile" :loading="importRunning" @click="executeImport" no-caps class="q-px-lg" icon="mdi-upload" />
          <q-btn v-if="importResult" label="Cerrar" color="secondary" unelevated v-close-popup @click="resetImport" no-caps class="q-px-lg" icon="mdi-check" />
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
  nroIncd: '', codVend: '', codCli: '',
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

const tieneFiltros = computed(() =>
  filtros.value.origin || filtros.value.pick ||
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
  filtros.value = { nroIncd: '', codVend: '', codCli: '', tipoInc: null, estado: null, usuario: null, usuarioCierre: null, responsable: null, pedidoSerie: '', pedidoNro: '', guia: '', oc: '', factura: '', desde: '', hasta: '' }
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

function excelDateToYYYYMMDD(val) {
  if (val == null || val === '') return ''
  if (typeof val === 'number') {
    const d = new Date((val - 25569) * 86400 * 1000)
    if (isNaN(d)) return String(val)
    return `${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getDate()).padStart(2,'0')}`
  }
  const s = String(val).trim()
  if (/^\d{8}$/.test(s)) return s
  const m = s.match(/^(\d{2})[\/-](\d{2})[\/-](\d{4})$/)
  if (m) return `${m[3]}${m[2]}${m[1]}`
  return s.replace(/\D/g, '')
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
      const esperados = ['SERIE', 'CORRELATIVO', 'TIPO_INCIDENCIA', 'FECHA_INCIDENCIA', 'CONTACTO', 'DIR_CONTACTO', 'TLF_CONTACTO', 'EMAIL_CONTACTO', 'MOTIVO']
      const faltantes = esperados.filter(h => !headers.some(x => x.toUpperCase() === h))
      if (faltantes.length) {
        $q.notify({ type: 'negative', message: `Faltan columnas: ${faltantes.join(', ')}` })
        importRunning.value = false
        return
      }

      const rows = json.map(r => ({
        serie: String(r.SERIE || r.serie || '').trim(),
        correlativo: String(r.CORRELATIVO || r.correlativo || '').trim(),
        tipoIncidencia: String(r.TIPO_INCIDENCIA || r.tipo_incidencia || '').trim(),
        fecha: excelDateToYYYYMMDD(r.FECHA_INCIDENCIA ?? r.fecha_incidencia ?? ''),
        contacto: String(r.CONTACTO || r.contacto || '').trim(),
        direccion: String(r.DIR_CONTACTO || r.dir_contacto || '').trim(),
        telefono: String(r.TLF_CONTACTO || r.tlf_contacto || '').trim(),
        email: String(r.EMAIL_CONTACTO || r.email_contacto || '').trim(),
        motivo: String(r.MOTIVO || r.motivo || '').trim(),
      }))

      importTotal.value = rows.length
      const result = await store.importarExcel(rows, auth.usuario, (proc, total, serie, correlativo) => {
        importProcessed.value = proc
        importProgress.value = proc / total
        importCurrent.value = { serie, correlativo }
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
    const meses = ['ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SETIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE']

    const columns = [
      { header: 'ORIGEN', key: 'ORIGEN' },
      { header: 'PICK ODOO', key: 'PICK ODOO' },
      { header: 'N°', key: 'N°' },
      { header: 'N° INCIDENCIA', key: 'N° INCIDENCIA' },
      { header: 'MES', key: 'MES' },
      { header: 'AÑO', key: 'AÑO' },
      { header: 'FECHA INGRESO INCID SISTEMA', key: 'FECHA INGRESO INCID SISTEMA' },
      { header: 'CD CLIENTE', key: 'CD CLIENTE' },
      { header: 'CLIENTE', key: 'CLIENTE' },
      { header: 'AREA', key: 'AREA' },
      { header: 'TIPO DE INCIDENCIA', key: 'TIPO DE INCIDENCIA' },
      { header: 'SR', key: 'SR' },
      { header: 'PEDIDO', key: 'PEDIDO' },
      { header: 'RESPONSABLE', key: 'RESPONSABLE' },
      { header: 'USUARIO', key: 'USUARIO' },
      { header: 'VENDEDOR', key: 'VENDEDOR' },
      { header: 'COMENTARIO', key: 'COMENTARIO' },
      { header: 'TIPO INCIDENCIA REAL', key: 'TIPO INCIDENCIA REAL' },
      { header: 'CÓDIGO', key: 'CÓDIGO' },
      { header: 'FECHA DE CIERRE', key: 'FECHA DE CIERRE' },
      { header: 'MARCA', key: 'MARCA' },
      { header: 'ESTADO ATC', key: 'ESTADO ATC' },
      { header: 'RESPONSABLE ATC', key: 'RESPONSABLE ATC' },
      { header: 'SEGUIMIENTO ATC', key: 'SEGUIMIENTO ATC' }
    ]

    const wb = new ExcelJS.Workbook()
    wb.creator = 'Módulo Incidencias'
    const ws = wb.addWorksheet('Incidencias')

    ws.columns = columns.map(c => ({
      header: c.header,
      key: c.key,
      width: c.key === 'CLIENTE' ? 40 : c.key === 'COMENTARIO' ? 50 : c.key === 'TIPO INCIDENCIA REAL' ? 40 : c.key === 'SEGUIMIENTO ATC' ? 30 : c.key === 'N° INCIDENCIA' ? 16 : c.key === 'MES' ? 12 : c.key === 'FECHA INGRESO INCID SISTEMA' ? 20 : c.key === 'CD CLIENTE' ? 12 : c.key === 'AREA' ? 10 : c.key === 'TIPO DE INCIDENCIA' ? 22 : c.key === 'PEDIDO' ? 10 : c.key === 'CÓDIGO' ? 14 : c.key === 'FECHA DE CIERRE' ? 20 : c.key === 'MARCA' ? 20 : 16
    }))

    const headerRow = ws.getRow(1)
    headerRow.height = 30
    headerRow.eachCell(cell => {
      cell.font = { name: 'Calibri', bold: true, color: { argb: 'FFFFFFFF' }, size: 10 }
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF415111' } }
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFB0B0B0' } },
        bottom: { style: 'thin', color: { argb: 'FFB0B0B0' } },
        left: { style: 'thin', color: { argb: 'FFB0B0B0' } },
        right: { style: 'thin', color: { argb: 'FFB0B0B0' } }
      }
    })

    data.forEach((r, i) => {
      const rowData = {
        'ORIGEN': r.ORIGIN || 'SPEED',
        'PICK ODOO': r.PICK_NAME || '',
        'N°': i + 1,
        'N° INCIDENCIA': `INCD-${String(r.ID).padStart(5, '0')}`,
        'MES': meses[Number(String(r.FECHAINCID).substring(4, 6)) - 1] || '',
        'AÑO': String(r.FECHAINCID).substring(0, 4) || '',
        'FECHA INGRESO INCID SISTEMA': r.FECHACREA ? `${String(r.FECHACREA).substring(6,8)}/${String(r.FECHACREA).substring(4,6)}/${String(r.FECHACREA).substring(0,4)}` : '',
        'CD CLIENTE': r.CODCLI,
        'CLIENTE': r.CLINOM || '',
        'AREA': r.CANAL || '',
        'TIPO DE INCIDENCIA': r.DESCTIPO || '',
        'SR': r.PHPVTA,
        'PEDIDO': r.PHNUME,
        'RESPONSABLE': r.USRENC || '',
        'USUARIO': r.USUARIOCREA || '',
        'VENDEDOR': r.AGENOM || '',
        'COMENTARIO': r.COMENTARIO || '',
        'TIPO INCIDENCIA REAL': r.DESCTIPOCIERRE || '',
        'CÓDIGO': '',
        'FECHA DE CIERRE': r.FECHCIERRE ? `${String(r.FECHCIERRE).substring(6,8)}/${String(r.FECHCIERRE).substring(4,6)}/${String(r.FECHCIERRE).substring(0,4)}` : '',
        'MARCA': '',
        'ESTADO ATC': labels[r.ESTADOINCD] || r.ESTADOINCD,
        'RESPONSABLE ATC': r.USRENC || '',
        'SEGUIMIENTO ATC': ''
      }
      const row = ws.addRow(rowData)
      row.height = 22
      const bgColor = i % 2 === 0 ? 'FFFEFEFE' : 'FFF2F5E6'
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
    })

    const buf = await wb.xlsx.writeBuffer()
    const blob = new Blob([buf], { type: 'application/octet-stream' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `Incidencias_${new Date().toISOString().slice(0,10)}.xlsx`
    a.click()
    URL.revokeObjectURL(url)

    const incs = new Set(data.map(r => r.ID)).size
    $q.notify({ type: 'positive', message: `${incs} incidencia(s) exportadas (${data.length} líneas)` })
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
.import-dialog {
  width: 480px;
  max-width: 90vw;
  border-radius: 16px !important;
  box-shadow: 0 12px 40px rgba(0,0,0,0.18);
}
.inc-card {
  border-radius: 12px !important;
  border: 1px solid #e8e8e8 !important;
  transition: box-shadow 0.15s ease, border-color 0.15s ease;
}
.inc-card:hover {
  border-color: #D2E186 !important;
  box-shadow: 0 2px 8px rgba(210, 225, 134, 0.3);
}
</style>
