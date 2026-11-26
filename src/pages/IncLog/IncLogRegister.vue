<template>
  <div class="q-pa-lg atc-page">
    <q-inner-loading :showing="loading" color="primary" size="48px" label="Cargando..." label-class="text-primary q-mt-sm" />
    <template v-if="!loading">
      <div class="register-heading q-mb-sm">
        <div class="text-h6 text-weight-bold">Registro LGST Speed</div>
        <div class="text-caption text-grey-7">Incidencias logísticas a partir de un vale de Speed</div>
      </div>

      <div class="lookup-bar">
        <div class="lookup-heading"><q-icon name="mdi-magnify" /><div><strong>Buscar vale</strong><span>Ingrese el almacén, vale, ejercicio y periodo</span></div></div>
        <div class="lookup-fields four">
          <q-input v-model="almacen" label="Almacén" outlined dense stack-label :disable="buscando" @keydown.enter.prevent="buscarVale" />
          <q-input v-model="vale" label="Vale" outlined dense stack-label :disable="buscando" @keydown.enter.prevent="buscarVale" />
          <q-input v-model="ejercicio" label="Ejercicio" outlined dense stack-label :disable="buscando" @keydown.enter.prevent="buscarVale" />
          <q-input v-model="periodo" label="Periodo" outlined dense stack-label :disable="buscando" @keydown.enter.prevent="buscarVale" />
          <q-btn label="Buscar" aria-label="Buscar vale" icon="mdi-magnify" class="primary-action" unelevated no-caps :loading="buscando" @click="buscarVale" />
        </div>
      </div>

      <div class="registration-layout">
        <div class="form-column">
          <q-card v-if="valeData" flat bordered class="pick-summary-card">
            <q-card-section class="section-title"><q-icon name="mdi-receipt" /><span>Datos del Vale</span><q-space /><strong class="pick-name">{{ almacen }}/{{ vale }}</strong></q-card-section>
            <q-card-section class="pick-fields">
              <div><span>Guía</span><strong>{{ valeData.MHREF3 || '—' }}</strong></div>
              <div><span>Fec. Movimiento</span><strong>{{ fmtFecha(valeData.MHFECH) }}</strong></div>
              <div class="wide-field"><span>Almacén/Vale Transf.</span><strong>{{ valeData.MHHRE1 || '—' }}</strong></div>
              <div><span>Usuario</span><strong>{{ valeData.MHUSER || '—' }}</strong></div>
              <div><span>Ejercicio</span><strong>{{ ejercicio || '—' }}</strong></div>
              <div><span>Periodo</span><strong>{{ periodo || '—' }}</strong></div>
            </q-card-section>
          </q-card>

          <q-card flat bordered class="incident-form-card">
            <q-card-section class="section-title"><q-icon name="mdi-format-list-bulleted" /> Cliente y Datos de Incidencia</q-card-section>
            <q-card-section class="row q-col-gutter-sm">
              <q-input v-model="codCli" label="Cód. Cliente" outlined dense readonly class="col-4" hide-bottom-space>
                <template #append><q-btn flat dense round size="sm" icon="mdi-magnify" aria-label="Buscar cliente" @click="openClienteDialog" /></template>
              </q-input>
              <q-input v-model="nomCli" label="Cliente" outlined dense readonly class="col-8" hide-bottom-space />
              <q-select v-model="tipoIncidencia" :options="store.tipos" option-value="IDTIPO" option-label="DESCTIPO" label="Tipo de incidencia" outlined dense class="col-12 col-sm-4" hide-bottom-space />
              <q-input v-model="fechaInc" label="Fecha de incidencia" type="date" stack-label outlined dense class="col-6 col-sm-4" hide-bottom-space />
              <q-select v-model="usuarioResponsable" :options="store.usuarios" label="Responsable" outlined dense clearable class="col-6 col-sm-4" hide-bottom-space />
            </q-card-section>
          </q-card>

          <q-card flat bordered class="contact-form-card">
            <q-card-section class="section-title"><q-icon name="mdi-account" /> Datos de Contacto</q-card-section>
            <q-card-section class="row q-col-gutter-sm">
              <q-input v-model="nomContacto" label="Contacto" outlined dense class="col-12 col-sm-4" autocomplete="off" hide-bottom-space />
              <q-input v-model="tlfContacto" label="Teléfono" outlined dense class="col-6 col-sm-4" autocomplete="off" hide-bottom-space />
              <q-input v-model="emailContacto" label="Correo" outlined dense class="col-6 col-sm-4" autocomplete="off" hide-bottom-space />
              <q-input v-model="dirContacto" label="Dirección" outlined dense class="col-12" autocomplete="off" hide-bottom-space />
            </q-card-section>
          </q-card>

          <q-card flat bordered class="reason-card">
            <q-card-section class="section-title"><q-icon name="mdi-text" /> Motivo de Incidencia</q-card-section>
            <q-card-section class="reason-content"><q-input v-model="motivo" label="Describa el motivo" type="textarea" rows="2" outlined dense hide-bottom-space /></q-card-section>
          </q-card>
        </div>

        <div class="product-column">
          <q-card flat bordered class="product-card available-card">
            <q-card-section class="section-title products-toolbar">
              <div><q-icon name="mdi-package-variant" /><span>Items del Vale</span><q-badge class="count-badge q-ml-xs">{{ itemsVale.length }}</q-badge></div>
              <div class="product-actions-compact">
                <q-btn label="Agregar" icon="mdi-plus" unelevated dense no-caps class="primary-action add-products-btn" :disable="selectedItems.length === 0" @click="agregarProductos" />
              </div>
            </q-card-section>
            <div class="product-scroll">
              <div v-if="!itemsVale.length" class="product-empty">Busque un vale para cargar sus productos.</div>
              <q-list separator>
                <q-item v-for="(item, i) in itemsVale" :key="i" clickable class="available-product" :class="{ 'is-selected': !!selectedItems.find(s => s.MDCOAR === item.MDCOAR) }" @click="toggleItem(item)">
                  <q-item-section side><q-checkbox :model-value="!!selectedItems.find(s => s.MDCOAR === item.MDCOAR)" :aria-label="`Seleccionar ${item.MDCOAR}`" @click.stop @update:model-value="toggleItem(item)" /></q-item-section>
                  <q-item-section>
                    <q-item-label class="product-code">{{ item.MDCOAR }}</q-item-label>
                    <q-item-label class="product-name">{{ item.ARTDES }}</q-item-label>
                  </q-item-section>
                  <q-item-section side class="product-values"><strong>{{ item.MDCANR }}</strong></q-item-section>
                </q-item>
              </q-list>
            </div>
          </q-card>

          <q-card flat bordered class="product-card selected-card">
            <q-card-section class="section-title"><q-icon name="mdi-clipboard-check-outline" /> Productos Seleccionados ({{ productosSeleccionados.length }})</q-card-section>
            <div class="product-scroll selected-scroll">
              <div v-if="!productosSeleccionados.length" class="product-empty">Agregue los artículos que presentan la incidencia.</div>
              <div v-for="(p, i) in productosSeleccionados" :key="i" class="selected-product">
                <div class="selected-index">{{ i + 1 }}</div>
                <div class="selected-info">
                  <div class="product-code">{{ p.codprod }}</div>
                  <div class="product-caption">Medida: {{ p.artmed || '—' }} · S/ {{ p.precprod }}</div>
                </div>
                <div class="selected-quantity">
                  <span>Cantidad afectada</span>
                  <q-input v-model="p.cantdev" type="number" min="0" :max="p.maxCant" outlined dense hide-bottom-space input-class="text-center text-weight-bold" @update:model-value="calcularMontoTotal" />
                  <small v-if="p.maxCant">Máx. {{ p.maxCant }}</small>
                </div>
                <q-btn flat round dense icon="mdi-trash-can-outline" class="remove-product" :aria-label="`Quitar ${p.codprod}`" @click="eliminarProducto(p)" />
              </div>
            </div>
            <q-card-section class="product-total"><div><strong>Monto a devolver</strong><span>{{ productosSeleccionados.length }} producto{{ productosSeleccionados.length === 1 ? '' : 's' }}</span></div><div>S/ {{ montoDev.toFixed(2) }}</div></q-card-section>
          </q-card>

          <div class="registration-actions">
            <q-btn label="Nuevo registro" icon="mdi-refresh" outline no-caps class="new-record-btn" :disable="registrando" @click="nuevo" />
            <q-btn label="Registrar incidencia" icon="mdi-check" unelevated no-caps class="primary-action submit-incident-btn" :loading="registrando" @click="registrarIncidencia" />
          </div>
        </div>
      </div>

      <ClienteDialog v-model="clienteDialog" @select="onClienteSelected" />
    </template>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useIncidentStore } from 'stores/incident'
import { useAuthStore } from 'stores/auth'
import { date, useQuasar } from 'quasar'
import { fmtFecha } from 'src/helpers/format'
import ClienteDialog from 'pages/Ayuda/ClienteDialog.vue'

const $q = useQuasar()

const store = useIncidentStore()
const auth = useAuthStore()
const splitterModel = ref(50)

const almacen = ref('')
const vale = ref('')
const ejercicio = ref('')
const periodo = ref('')
const buscando = ref(false)
const valeData = ref(null)
const codCli = ref('')
const nomCli = ref('')
const tipoIncidencia = ref(null)
const usuarioResponsable = ref(auth.usuario || '')
const fechaInc = ref(date.formatDate(Date.now(), 'YYYY-MM-DD'))
const nomContacto = ref('')
const dirContacto = ref('')
const tlfContacto = ref('')
const emailContacto = ref('')
const motivo = ref('')
const montoDev = ref(0)
const itemsVale = ref([])
const selectedItems = ref([])
const productosSeleccionados = ref([])
const registrando = ref(false)
const clienteDialog = ref(false)
const loading = ref(true)

onMounted(async () => {
  await store.loadTipos()
  loading.value = false
})

function toggleItem(item) {
  const idx = selectedItems.value.findIndex(s => s.MDCOAR === item.MDCOAR)
  if (idx >= 0) {
    selectedItems.value.splice(idx, 1)
  } else {
    selectedItems.value.push(item)
  }
}

async function buscarVale() {
  buscando.value = true
  try {
    const result = await store.searchVale(almacen.value, vale.value, ejercicio.value, periodo.value)
    if (result.ok) {
      valeData.value = result.data
      const detalle = await store.searchValeDetalle(almacen.value, vale.value, ejercicio.value, periodo.value)
      itemsVale.value = detalle.data || []
    } else {
      $q.notify({ type: 'negative', message: 'Vale no encontrado' })
    }
  } catch (err) {
    $q.notify({ type: 'negative', message: 'Error: ' + (err.message || err) })
  } finally {
    buscando.value = false
  }
}

function agregarProductos() {
  selectedItems.value.forEach(item => {
    if (!productosSeleccionados.value.find(p => p.codprod === item.MDCOAR)) {
      productosSeleccionados.value.push({
        codprod: item.MDCOAR,
        artmed: item.MDUMER || '',
        precprod: item.MDCUNA || 0,
        cantdev: item.MDCANR || 0,
        maxCant: item.MDCANR || 0,
      })
    }
  })
  selectedItems.value = []
  calcularMontoTotal()
}

function eliminarProducto(row) {
  const idx = productosSeleccionados.value.findIndex(p => p.codprod === row.codprod)
  if (idx >= 0) {
    productosSeleccionados.value.splice(idx, 1)
    calcularMontoTotal()
  }
}

function calcularMontoTotal() {
  montoDev.value = productosSeleccionados.value.reduce((sum, p) => sum + (parseFloat(p.precprod) || 0) * (parseFloat(p.cantdev) || 0), 0)
}

function openClienteDialog() {
  clienteDialog.value = true
}

async function onClienteSelected(cliente) {
  codCli.value = cliente.CLICVE
  nomCli.value = cliente.CLINOM
  const resp = await store.buscarResponsable(cliente.CLICVE)
  if (resp) usuarioResponsable.value = resp
}

async function registrarIncidencia() {
  if (!valeData.value || !tipoIncidencia.value) {
    $q.notify({ type: 'warning', message: 'Complete los datos requeridos' })
    return
  }
  registrando.value = true
  try {
    const isLogisticUser = ['HURRUTIA', 'FARONES', 'AGUTIERREZ'].includes(auth.usuario)
    const cabecera = {
      canal: isLogisticUser ? 'VCONTR' : 'LURIN',
      codvend: isLogisticUser ? '034' : '',
      codcli: codCli.value,
      phpvta: 0,
      phnume: 0,
      fechaincid: Number(fechaInc.value.replace(/-/g, '')),
      montdev: montoDev.value,
      moneda: 0,
      nomcontacto: nomContacto.value,
      numtlfo: tlfContacto.value,
      direccontact: dirContacto.value,
      emailcontact: emailContacto.value,
      comentario: motivo.value,
      tipincd: Number(tipoIncidencia.value.IDTIPO),
      usuariocrea: auth.usuario,
      usrenc: usuarioResponsable.value || auth.usuario,
      ejercicio: Number(ejercicio.value) || 0,
      periodo: Number(periodo.value) || 0,
      almacen: almacen.value,
      vale: Number(vale.value) || 0
    }
    await store.registrarCabecera(cabecera)
    const id = await store.obtenerIdVale(Number(ejercicio.value) || 0, Number(periodo.value) || 0, almacen.value, Number(vale.value) || 0)

    for (let i = 0; i < productosSeleccionados.value.length; i++) {
      const p = productosSeleccionados.value[i]
      await store.registrarDetalle({
        id_indh: id,
        itemincd: i + 1,
        codprod: p.codprod,
        artabc: '',
        artmar: '',
        precprod: Number(p.precprod) || 0,
        cantdev: Number(p.cantdev) || 0,
        artmed: p.artmed,
        vale: Number(vale.value) || 0,
        cantvale: Number(p.cantdev) || 0
      })
    }

    $q.notify({ type: 'positive', message: `Incidencia #${id} registrada correctamente` })
    nuevo()
  } catch (err) {
    $q.notify({ type: 'negative', message: 'Error al registrar: ' + (err.response?.data?.error || err.message) })
  } finally {
    registrando.value = false
  }
}

function nuevo() {
  valeData.value = null
  almacen.value = ''
  vale.value = ''
  ejercicio.value = ''
  periodo.value = ''
  codCli.value = ''
  nomCli.value = ''
  tipoIncidencia.value = null
  fechaInc.value = date.formatDate(Date.now(), 'YYYY-MM-DD')
  nomContacto.value = ''
  dirContacto.value = ''
  tlfContacto.value = ''
  emailContacto.value = ''
  motivo.value = ''
  montoDev.value = 0
  itemsVale.value = []
  selectedItems.value = []
  productosSeleccionados.value = []
}
</script>

<style scoped src="../../css/atc-register.css"></style>
