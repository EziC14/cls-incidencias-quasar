<template>
  <div class="q-pa-lg atc-page">
    <q-inner-loading :showing="loading" color="primary" size="48px" label="Cargando..." label-class="text-primary q-mt-sm" />
    <template v-if="!loading">
      <div class="register-heading q-mb-sm">
        <div class="text-h6 text-weight-bold">Registro ATC Speed</div>
        <div class="text-caption text-grey-7">Incidencias corporativas a partir de un pedido de Speed</div>
      </div>

      <div class="lookup-bar">
        <div class="lookup-heading"><q-icon name="mdi-magnify" /><div><strong>Buscar pedido</strong><span>Ingrese la serie y el correlativo del pedido</span></div></div>
        <div class="lookup-fields">
          <q-input v-model="serie" label="Serie" outlined dense stack-label :disable="buscando" @keydown.enter.prevent="buscarPedido" />
          <q-input v-model="correlativo" label="Correlativo" outlined dense stack-label inputmode="numeric" :disable="buscando" @keydown.enter.prevent="buscarPedido" />
          <q-btn label="Buscar" aria-label="Buscar pedido" icon="mdi-magnify" class="primary-action" unelevated no-caps :loading="buscando" @click="buscarPedido" />
        </div>
      </div>

      <div class="registration-layout">
        <div class="form-column">
          <q-card v-if="pedido" flat bordered class="pick-summary-card">
            <q-card-section class="section-title"><q-icon name="mdi-truck-delivery" /><span>Datos del Pedido</span><q-space /><strong class="pick-name">{{ serie }}-{{ correlativo }}</strong></q-card-section>
            <q-card-section class="pick-fields">
              <div><span>Cód. Cliente</span><strong>{{ pedido.PHCLIE || '—' }}</strong></div>
              <div class="wide-field"><span>Cliente</span><strong>{{ pedido.PHNOMC || '—' }}</strong></div>
              <div><span>Nro Guía</span><strong>{{ guia || '—' }}</strong></div>
              <div><span>Fec. Guía</span><strong>{{ fmtFecha(fecGuia) }}</strong></div>
              <div><span>Nro Factura</span><strong>{{ nroFact || '—' }}</strong></div>
              <div><span>Fec. Factura</span><strong>{{ fmtFecha(fecFact) }}</strong></div>
              <div><span>Nro OC</span><strong>{{ nroOC || '—' }}</strong></div>
              <div><span>Fec. OC</span><strong>{{ fmtFecha(fecOC) }}</strong></div>
              <div><span>Monto OC</span><strong>S/ {{ montoOC || '0.00' }}</strong></div>
              <div><span>Moneda</span><strong>{{ moneda === 0 ? 'SOLES' : moneda === 1 ? 'DÓLARES' : (moneda ?? '—') }}</strong></div>
            </q-card-section>
          </q-card>

          <q-card flat bordered class="incident-form-card">
            <q-card-section class="section-title"><q-icon name="mdi-format-list-bulleted" /> Datos de Incidencia</q-card-section>
            <q-card-section class="row q-col-gutter-sm">
              <q-input v-model="codVend" label="Cód. Vendedor" outlined dense class="col-4" hide-bottom-space>
                <template #append><q-btn flat dense round size="sm" icon="mdi-magnify" aria-label="Buscar vendedor" @click="openVendedorDialog" /></template>
              </q-input>
              <q-input v-model="nomVend" label="Vendedor" outlined dense class="col-5" :readonly="!modVendedor" hide-bottom-space>
                <template #append><q-btn flat dense round size="sm" :icon="modVendedor ? 'mdi-lock-open-variant' : 'mdi-lock'" :color="modVendedor ? 'primary' : 'grey-5'" :aria-label="modVendedor ? 'Bloquear vendedor' : 'Editar vendedor'" @click="modVendedor = !modVendedor" /></template>
              </q-input>
              <q-input v-model="canal" label="Canal" outlined dense class="col-3" :readonly="!modVendedor" hide-bottom-space />
              <q-select v-model="tipoIncidencia" :options="store.tipos" option-value="IDTIPO" option-label="DESCTIPO" label="Tipo de incidencia" outlined dense class="col-12 col-sm-4" hide-bottom-space />
              <q-input v-model="fechaInc" label="Fecha de incidencia" type="date" stack-label outlined dense class="col-6 col-sm-4" hide-bottom-space />
              <q-select v-model="usuarioResponsable" :options="store.usuarios" label="Responsable" outlined dense clearable class="col-6 col-sm-4" hide-bottom-space />
            </q-card-section>
          </q-card>

          <q-card flat bordered class="contact-form-card">
            <q-card-section class="section-title"><q-icon name="mdi-account" /> Datos de Contacto</q-card-section>
            <q-card-section class="row q-col-gutter-sm">
              <q-input v-model="nomContacto" label="Contacto" outlined dense class="col-12 col-sm-4" autocomplete="off" hide-bottom-space />
              <q-input v-model="tlfContacto" label="Teléfono" mask="### ### ###" fill-mask=" " outlined dense class="col-6 col-sm-4" autocomplete="off" hide-bottom-space />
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
              <div><q-icon name="mdi-package-variant" /><span>Items del Pedido</span><q-badge class="count-badge q-ml-xs">{{ itemsDisponibles.length }}</q-badge></div>
              <div class="product-actions-compact">
                <q-btn label="Seleccionar todos" icon="mdi-checkbox-multiple-marked-outline" flat dense no-caps class="select-all-btn" :disable="!itemsDisponibles.length" @click="toggleAllItems" />
                <q-btn label="Agregar" icon="mdi-plus" unelevated dense no-caps class="primary-action add-products-btn" :disable="selectedItems.length === 0" @click="agregarProductos" />
              </div>
            </q-card-section>
            <div class="product-scroll">
              <div v-if="!itemsDisponibles.length" class="product-empty">{{ itemsPedido.length ? 'Todos los productos fueron agregados.' : 'Busque un pedido para cargar sus productos.' }}</div>
              <q-list separator>
                <q-item v-for="item in itemsDisponibles" :key="item._idx" clickable class="available-product" :class="{ 'is-selected': !!selectedItems.find(s => s._idx === item._idx) }" @click="toggleItem(item)">
                  <q-item-section side><q-checkbox :model-value="!!selectedItems.find(s => s._idx === item._idx)" :aria-label="`Seleccionar ${item.PDARTI}`" @click.stop @update:model-value="toggleItem(item)" /></q-item-section>
                  <q-item-section>
                    <q-item-label class="product-code">{{ item.PDARTI }}</q-item-label>
                    <q-item-label class="product-name">{{ item.ARTDES }}</q-item-label>
                    <q-item-label v-if="item.VALE" caption>Vale: {{ item.VALE }} · Cant.: {{ item.CANTREQ }}</q-item-label>
                  </q-item-section>
                  <q-item-section side class="product-values"><strong>{{ item.PDCANT }} {{ item.ARTMED || '' }}</strong><span>S/ {{ item.PDUNIT }}</span></q-item-section>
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
                  <div class="product-caption">ABC: {{ p.artabc }} · Marca: {{ p.artmar }} · Medida: {{ p.artmed }}</div>
                  <div class="product-caption">S/ {{ p.precprod }}<template v-if="p.vale"> · Vale: {{ p.vale }} · Cant.: {{ p.cantreq }}</template></div>
                </div>
                <div class="selected-quantity">
                  <span>Cantidad afectada</span>
                  <q-input v-model="p.cantdev" type="number" min="0" :max="p.maxCant" outlined dense hide-bottom-space input-class="text-center text-weight-bold" @update:model-value="validarCantidad(p)" />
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

      <VendedorDialog v-model="vendedorDialog" @select="onVendedorSelected" />
    </template>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useIncidentStore } from 'stores/incident'
import { useAuthStore } from 'stores/auth'
import { date, useQuasar } from 'quasar'
import { fmtFecha } from 'src/helpers/format'
import VendedorDialog from 'pages/Ayuda/VendedorDialog.vue'

const $q = useQuasar()

const store = useIncidentStore()
const auth = useAuthStore()
const splitterModel = ref(50)

const serie = ref('')
const correlativo = ref('')
const buscando = ref(false)
const pedido = ref(null)
const guia = ref('')
const fecGuia = ref('')
const nroFact = ref('')
const fecFact = ref('')
const nroOC = ref('')
const fecOC = ref('')
const montoOC = ref('')
const moneda = ref('')
const codVend = ref('')
const nomVend = ref('')
const canal = ref('')
const tipoIncidencia = ref(null)
const fechaInc = ref(date.formatDate(Date.now(), 'YYYY-MM-DD'))
const modVendedor = ref(false)
const usuarioResponsable = ref(auth.usuario || '')
const nomContacto = ref('')
const dirContacto = ref('')
const tlfContacto = ref('')
const emailContacto = ref('')
const motivo = ref('')
const montoDev = ref(0)
const itemsPedido = ref([])
const selectedItems = ref([])
const productosSeleccionados = ref([])
const registrando = ref(false)
const vendedorDialog = ref(false)
const loading = ref(true)

const itemsDisponibles = computed(() => {
  const addedIdx = productosSeleccionados.value.map(p => p._idx)
  return itemsPedido.value.filter(item => !addedIdx.includes(item._idx))
})

onMounted(async () => {
  await store.loadTipos()
  loading.value = false
})

async function buscarPedido() {
  buscando.value = true
  try {
    const result = await store.searchPedido(serie.value, correlativo.value)
    if (result.ok) {
      pedido.value = result.data
      guia.value = result.data.PDGUIA || ''
      fecGuia.value = result.data.PDFECG || ''
      nroFact.value = result.data.PDTDOC && result.data.PDFABO ? result.data.PDTDOC + '-' + result.data.PDFABO : (result.data.PDTDOC || result.data.PDFABO || '')
      fecFact.value = result.data.PDFECF || ''
      nroOC.value = result.data.PHREF1 || ''
      fecOC.value = result.data.PHFEIN || ''
      const monto = parseFloat(result.data.PHNVVA) || parseFloat(result.data.PHEVVA) || 0
      montoOC.value = monto.toFixed(2)
      moneda.value = result.data.PHMONE

      if (result.data.PHUSAP) {
        codVend.value = result.data.PHUSAP
        // Auto-asignar responsable por cliente
        const resp = await store.buscarResponsable(result.data.PHCLIE)
        if (resp) usuarioResponsable.value = resp

        const vres = await store._query(
          `SELECT AGECVE, AGENOM, TBALF2 AS CANAL
           FROM SPEED400CS.TAGEN
           LEFT JOIN SPEED400CS.TTABD ON TBALF1 = AGECVE AND TBIDEN = 'CNVEN'
           WHERE AGECVE = ?`,
          [result.data.PHUSAP])
        if (vres.length > 0) {
          nomVend.value = vres[0].AGENOM || ''
          canal.value = vres[0].CANAL || ''
        }
      }

      const detalle = await store.searchPedidoDetalle(serie.value, correlativo.value)
      itemsPedido.value = (detalle.data || []).map((item, idx) => ({ ...item, _idx: idx }))
    } else {
      $q.notify({ type: 'negative', message: result.error || 'Pedido no encontrado' })
    }
  } catch (err) {
    $q.notify({ type: 'negative', message: 'Error: ' + (err.message || err) })
  } finally {
    buscando.value = false
  }
}

function toggleItem(item) {
  const found = selectedItems.value.find(s => s._idx === item._idx)
  if (found) selectedItems.value.splice(selectedItems.value.indexOf(found), 1)
  else selectedItems.value.push({ ...item })
}

function toggleAllItems() {
  if (selectedItems.value.length === itemsDisponibles.value.length) {
    selectedItems.value = []
  } else {
    selectedItems.value = itemsDisponibles.value.map(item => ({ ...item }))
  }
}

function agregarProductos() {
  selectedItems.value.forEach(item => {
    const existente = productosSeleccionados.value.find(p => p._idx === item._idx)
    if (!existente) {
      productosSeleccionados.value.push({
        _idx: item._idx,
        codprod: item.PDARTI,
        artabc: item.ARTABC || '',
        artmar: item.ARTMAR || '',
        precprod: item.PDUNIT || 0,
        cantdev: item.PDCANT || 0,
        maxCant: item.PDCANT || 0,
        artmed: item.ARTMED || '',
        vale: item.VALE || '',
        cantreq: item.CANTREQ || 0
      })
    }
  })
  selectedItems.value = []
  calcularMontoTotal()
}

function validarCantidad(p) {
  const val = Number(p.cantdev)
  if (val > p.maxCant) p.cantdev = p.maxCant
  if (val < 0) p.cantdev = 0
  calcularMontoTotal()
}

function eliminarProducto(row) {
  const idx = productosSeleccionados.value.findIndex(p => p._idx === row._idx && p.codprod === row.codprod)
  if (idx >= 0) {
    productosSeleccionados.value.splice(idx, 1)
    calcularMontoTotal()
  }
}

function calcularMontoTotal() {
  montoDev.value = productosSeleccionados.value.reduce((sum, p) => sum + (parseFloat(p.precprod) || 0) * (parseFloat(p.cantdev) || 0), 0)
}

function openVendedorDialog() {
  vendedorDialog.value = true
}

function onVendedorSelected(vendedor) {
  codVend.value = vendedor.AGECVE
  nomVend.value = vendedor.AGENOM
  canal.value = vendedor.CANAL || ''
}

async function registrarIncidencia() {
  if (!pedido.value || !tipoIncidencia.value) {
    $q.notify({ type: 'warning', message: 'Complete los datos requeridos' })
    return
  }
  const tlf = tlfContacto.value.replace(/\s/g, '')
  if (tlf && tlf.length !== 9) {
    $q.notify({ type: 'warning', message: 'El teléfono debe tener 9 dígitos' })
    return
  }
  registrando.value = true
  try {
    const cabecera = {
      canal: canal.value,
      codvend: codVend.value,
      codcli: pedido.value.PHCLIE,
      phpvta: Number(serie.value),
      phnume: Number(correlativo.value),
      fechaincid: Number(fechaInc.value.replace(/-/g, '')),
      montdev: montoDev.value,
      moneda: moneda.value,
      nomcontacto: nomContacto.value,
      numtlfo: tlf,
      direccontact: dirContacto.value,
      emailcontact: emailContacto.value,
      comentario: motivo.value,
      tipincd: Number(tipoIncidencia.value.IDTIPO),
      usuariocrea: auth.usuario,
      usrenc: usuarioResponsable.value || auth.usuario,
      ejercicio: '',
      periodo: '',
      almacen: '',
      vale: ''
    }
    await store.registrarCabecera(cabecera)
    const id = await store.obtenerId(serie.value, correlativo.value, pedido.value.PHCLIE)

    for (let i = 0; i < productosSeleccionados.value.length; i++) {
      const p = productosSeleccionados.value[i]
      await store.registrarDetalle({
        id_indh: id,
        itemincd: i + 1,
        codprod: p.codprod,
        artabc: p.artabc,
        artmar: p.artmar,
        precprod: Number(p.precprod) || 0,
        cantdev: Number(p.cantdev) || 0,
        artmed: p.artmed || '',
        vale: p.vale ? String(p.vale).slice(0, 8) : '',
        cantvale: Number(p.cantreq) || 0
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
  pedido.value = null
  serie.value = ''
  correlativo.value = ''
  guia.value = ''
  fecGuia.value = ''
  nroFact.value = ''
  fecFact.value = ''
  nroOC.value = ''
  fecOC.value = ''
  montoOC.value = ''
  moneda.value = ''
  codVend.value = ''
  nomVend.value = ''
  canal.value = ''
  tipoIncidencia.value = null
  fechaInc.value = date.formatDate(Date.now(), 'YYYY-MM-DD')
  modVendedor.value = false
  usuarioResponsable.value = auth.usuario || ''
  nomContacto.value = ''
  dirContacto.value = ''
  tlfContacto.value = ''
  emailContacto.value = ''
  motivo.value = ''
  montoDev.value = 0
  itemsPedido.value = []
  selectedItems.value = []
  productosSeleccionados.value = []
}
</script>

<style scoped src="../../css/atc-register.css"></style>
