<template>
  <div class="q-pa-lg incident-detail" :class="incidencia?.ORIGIN === 'ODOO' ? 'detail-origin-odoo' : 'detail-origin-speed'">
    <q-inner-loading :showing="loading" color="primary" size="48px" label="Cargando..." label-class="text-primary q-mt-sm" />
    <div class="detail-heading row items-center q-mb-md">
      <q-btn flat round icon="mdi-arrow-left" @click="$router.back()" class="detail-back-btn q-mr-xs" dense aria-label="Volver" />
      <div>
        <div class="detail-title">INCD-{{ String(incidencia?.ID || id).padStart(4, '0') }}</div>
        <div class="text-caption text-grey-7">Detalle de la incidencia · Atención al cliente</div>
        <div class="row items-center q-gutter-xs q-mt-xs"><q-badge class="origin-badge" :class="incidencia?.ORIGIN === 'ODOO' ? 'origin-odoo' : 'origin-speed'">{{ incidencia?.ORIGIN || 'SPEED' }}</q-badge><q-badge v-if="incidencia?.ORIGIN==='ODOO'" class="detail-stage-badge" :class="incidencia?.STAGE==='PREENTREGA'?'stage-pre':'stage-post'">{{ incidencia?.STAGE==='PREENTREGA'?'Preentrega':'Postentrega' }}</q-badge></div>
      </div>
      <q-space />
      <div v-if="incidencia" class="detail-actions">
      <q-btn v-if="auth.isAdmin && incidencia?.ESTADOINCD === '22'" label="Iniciar atención" class="detail-action action-start" icon="mdi-play-circle-outline" @click="iniciarAtencion" unelevated no-caps />
      <q-btn v-if="auth.isAdmin && incidencia?.ESTADOINCD === '34'" label="Volver a pendiente" icon="mdi-undo-variant" outline @click="reabrirIncidencia" class="detail-action action-reopen" no-caps />
      <q-btn v-if="auth.isAdmin && incidencia?.ESTADOINCD === '34'" label="Cerrar incidencia" icon="mdi-check-circle-outline" @click="openCierre" unelevated class="detail-action action-close" no-caps />
      <q-btn v-if="incidencia?.ESTADOINCD !== '22' && incidencia?.ESTADOINCD !== '34'" label="Ver cierre" icon="mdi-check-circle-outline" @click="openCierreInfo" outline class="detail-action action-view-close" no-caps />
      <q-btn v-if="auth.isAdmin" label="Historial" icon="mdi-history" @click="openHistorial" outline class="detail-action action-history" no-caps />
      </div>
    </div>

    <section v-if="incidencia" class="overview">
      <div class="overview-general">
        <div class="overview-heading"><q-icon name="mdi-information-outline" /> Información general <q-badge :color="estadoColor">{{ getEstadoLabel(incidencia.ESTADOINCD) }}</q-badge></div>
        <div class="overview-fields">
          <div class="wide-field"><span>Cliente</span><strong>{{ incidencia.CLINOM || '—' }}</strong><small>{{ incidencia.CODCLI }}</small></div>
          <div><span>Tipo de incidencia</span><strong>{{ incidencia.DESCTIPO || '—' }}</strong></div>
          <div><span>Fecha</span><strong>{{ fmtFecha(incidencia.FECHAINCID) }}</strong></div>
          <div><span>Responsable</span><strong>{{ incidencia.USRENC || '—' }} <q-btn v-if="auth.isAdmin && ['22','34'].includes(incidencia.ESTADOINCD)" flat round dense size="xs" icon="mdi-pencil" aria-label="Cambiar responsable" @click="editarResponsable=true" /></strong></div>
          <div class="wide-field"><span>Vendedor</span><strong>{{ incidencia.AGENOM || '—' }} <small>· {{ incidencia.CODVEND }}</small></strong></div>
          <div><span>Creado por</span><strong>{{ incidencia.USUARIOCREA || '—' }}</strong></div>
          <div v-if="incidencia.ORIGIN !== 'ODOO'"><span>Canal</span><strong>{{ incidencia.CANAL || '—' }}</strong></div>
        </div>
      </div>
      <div class="overview-contact">
        <div class="overview-heading"><q-icon name="mdi-account-outline" /> Contacto de la incidencia</div>
        <div class="contact-grid">
          <div><span>Nombre</span><strong>{{ incidencia.NOMCONTACTO || '—' }}</strong></div>
          <div><span>Teléfono</span><strong>{{ incidencia.NUMTLFO || '—' }}</strong></div>
          <div><span>Correo</span><strong>{{ incidencia.EMAILCONT || '—' }}</strong></div>
          <div><span>Dirección</span><strong>{{ incidencia.DIRECCONT || '—' }}</strong></div>
        </div>
      </div>
      <div class="overview-reason"><span>Motivo</span><div>{{ incidencia.COMENTARIO || 'Sin motivo registrado.' }}</div></div>
    </section>
    <div v-if="incidencia" class="detail-body">
      <div class="detail-main">
        <div class="detail-main-content">
        <q-banner v-if="documentWarning" class="bg-orange-1">{{ documentWarning }}</q-banner>
        <OdooDocuments v-if="incidencia.ODOO" :snapshot="incidencia.ODOO" :incident-id="id" />
        <q-card flat bordered class="evidence-card">
          <q-card-section class="detail-section-title row items-center"><q-icon name="mdi-paperclip" class="q-mr-sm" /> Evidencias y adjuntos <q-badge class="count-badge q-ml-sm">{{ incidencia.EVIDENCE?.length || 0 }}</q-badge></q-card-section>
          <q-card-section v-if="canAddAttachments" class="attachment-editor">
            <q-file v-model="attachmentFiles" multiple append borderless dense class="attachment-picker"
              :disable="uploadingAttachments || (incidencia.EVIDENCE?.length || 0)>=5"
              :display-value="uploadingAttachments ? 'Guardando archivos...' : (incidencia.EVIDENCE?.length || 0)>=5 ? 'Límite de 5 archivos alcanzado' : incidencia.ESTADOINCD==='21' ? 'Agregar documentos al cierre' : 'Agregar archivos'"
              @update:model-value="uploadAttachments">
              <template #prepend><q-icon name="mdi-cloud-upload-outline" /></template>
              <template #append><q-spinner v-if="uploadingAttachments" size="18px" /><q-icon v-else name="mdi-plus-circle-outline" /></template>
            </q-file>
            <span>{{ incidencia.ESTADOINCD==='21' ? 'Solo agrega documentos; el cierre y el estado no se modifican.' : 'Documentos, correos e imágenes hasta 10 MB · videos hasta 25 MB' }}</span>
          </q-card-section>
          <q-list v-if="incidencia.EVIDENCE?.length" separator dense>
            <q-item v-for="file in incidencia.EVIDENCE" :key="file.ID">
              <q-item-section avatar><q-icon :name="fileTypeIcon(file.MIME_TYPE)" class="evidence-type-icon" /></q-item-section>
              <q-item-section><q-item-label>{{ file.FILE_NAME }}</q-item-label><q-item-label caption>{{ formatFileSize(file.FILE_SIZE) }}</q-item-label></q-item-section>
              <q-item-section side><div class="row no-wrap"><q-btn flat round dense icon="mdi-eye-outline" class="evidence-download-btn" :loading="openingEvidence===file.ID" :aria-label="`Ver ${file.FILE_NAME}`" @click="openEvidence(file)"><q-tooltip>Ver adjunto</q-tooltip></q-btn><q-btn flat round dense icon="mdi-download" class="evidence-download-btn" :loading="downloadingEvidence===file.ID" :aria-label="`Descargar ${file.FILE_NAME}`" @click="downloadEvidence(file)"><q-tooltip>Descargar</q-tooltip></q-btn><q-btn v-if="canDeleteAttachments" flat round dense icon="mdi-trash-can-outline" class="attachment-delete-btn" :loading="deletingAttachment===file.ID" :aria-label="`Eliminar ${file.FILE_NAME}`" @click="deleteAttachment(file)" /></div></q-item-section>
            </q-item>
          </q-list>
          <q-card-section v-else class="text-caption text-grey-7">Esta incidencia no tiene archivos adjuntos.</q-card-section>
        </q-card>

        <q-card flat bordered class="q-mb-md" v-if="incidencia.PHPVTA">
          <q-card-section class="detail-section-title">
            <div class="row items-center">
              <q-icon name="mdi-truck-delivery" size="sm" class="q-mr-sm" />
              <span class="text-weight-bold">Pedido / Guía / Factura</span>
            </div>
          </q-card-section>
          <q-card-section class="q-pt-sm q-pb-md">
            <div class="row q-col-gutter-sm">
              <div class="col-6 col-sm-3">
                <div class="text-caption text-grey-7 q-mb-xs">Serie</div>
                <div class="text-body2 text-weight-medium">{{ incidencia.PHPVTA }}</div>
              </div>
              <div class="col-6 col-sm-3">
                <div class="text-caption text-grey-7 q-mb-xs">Pedido</div>
                <div class="text-body2 text-weight-medium">{{ incidencia.PHNUME }}</div>
              </div>
              <div class="col-6 col-sm-3">
                <div class="text-caption text-grey-7 q-mb-xs">Nro Guía</div>
                <div class="text-body2 text-weight-medium">{{ incidencia.PDGUIA || '—' }}</div>
              </div>
              <div class="col-6 col-sm-3">
                <div class="text-caption text-grey-7 q-mb-xs">Fec. Guía</div>
                <div class="text-body2 text-weight-medium">{{ fmtFecha(incidencia.PDFECG) }}</div>
              </div>
              <div class="col-6 col-sm-3">
                <div class="text-caption text-grey-7 q-mb-xs">Factura</div>
                <div class="text-body2 text-weight-medium">{{ fmtFactura }}</div>
              </div>
              <div class="col-6 col-sm-3">
                <div class="text-caption text-grey-7 q-mb-xs">Fec. Fact.</div>
                <div class="text-body2 text-weight-medium">{{ fmtFecha(incidencia.PDFECF) }}</div>
              </div>
              <div class="col-6 col-sm-3">
                <div class="text-caption text-grey-7 q-mb-xs">OC</div>
                <div class="text-body2 text-weight-medium">{{ incidencia.PHREF1 || '—' }}</div>
              </div>
              <div class="col-6 col-sm-3">
                <div class="text-caption text-grey-7 q-mb-xs">Fec. OC</div>
                <div class="text-body2 text-weight-medium">{{ fmtFecha(incidencia.PHFEIN) }}</div>
              </div>
              <div class="col-6 col-sm-3">
                <div class="text-caption text-grey-7 q-mb-xs">Moneda</div>
                <div class="text-body2 text-weight-medium">
                  <q-chip v-if="incidencia.MONEDA === 1" size="sm" dense class="currency-chip">USD</q-chip>
                  <q-chip v-else size="sm" dense class="currency-chip">SOLES</q-chip>
                </div>
              </div>
              <div class="col-6 col-sm-3">
                <div class="text-caption text-grey-7 q-mb-xs">Monto Dev.</div>
                <div class="text-body2 text-weight-medium">{{ currency }} {{ fmtMoney(incidencia.MONTDEV) }}</div>
              </div>
              <div class="col-6 col-sm-3">
                <div class="text-caption text-grey-7 q-mb-xs">Monto OC</div>
                <div class="text-body2 text-weight-medium">{{ currency }} {{ fmtMoney(incidencia.PHNVVA || incidencia.PHEVVA) }}</div>
              </div>
            </div>
          </q-card-section>
        </q-card>

        <q-card flat bordered class="q-mb-md" v-if="incidencia.VALE">
          <q-card-section class="detail-section-title">
            <div class="row items-center">
              <q-icon name="mdi-receipt" size="sm" class="q-mr-sm" />
              <span class="text-weight-bold">Vale</span>
            </div>
          </q-card-section>
          <q-card-section class="q-pt-sm q-pb-md">
            <div class="row q-col-gutter-sm">
              <div class="col-6 col-sm-4">
                <div class="text-caption text-grey-7 q-mb-xs">Almacén</div>
                <div class="text-body2 text-weight-medium">{{ incidencia.ALMACEN }}</div>
              </div>
              <div class="col-6 col-sm-4">
                <div class="text-caption text-grey-7 q-mb-xs">Vale</div>
                <div class="text-body2 text-weight-medium">{{ incidencia.VALE }}</div>
              </div>
              <div class="col-6 col-sm-2">
                <div class="text-caption text-grey-7 q-mb-xs">Ejercicio</div>
                <div class="text-body2 text-weight-medium">{{ incidencia.EJERCICIO }}</div>
              </div>
              <div class="col-6 col-sm-2">
                <div class="text-caption text-grey-7 q-mb-xs">Periodo</div>
                <div class="text-body2 text-weight-medium">{{ incidencia.PERIODO }}</div>
              </div>
              <div class="col-6 col-sm-4">
                <div class="text-caption text-grey-7 q-mb-xs">Guía Vale</div>
                <div class="text-body2 text-weight-medium">{{ incidencia.MHREF3 || '—' }}</div>
              </div>
              <div class="col-6 col-sm-4">
                <div class="text-caption text-grey-7 q-mb-xs">Fec. Vale</div>
                <div class="text-body2 text-weight-medium">{{ fmtFecha(incidencia.MHFECH) }}</div>
              </div>
            </div>
          </q-card-section>
        </q-card>


      </div>

      </div>
      <div class="detail-sidebar">
        <q-card flat bordered class="products-card">
          <q-card-section class="detail-section-title row items-center"><q-icon name="mdi-package-variant" class="q-mr-sm" /> Productos afectados <q-badge class="count-badge q-ml-sm">{{ detalles.length }}</q-badge></q-card-section>
          <q-card-section class="detail-total"><div><div class="text-weight-medium">Monto afectado</div><div class="text-caption text-grey-7">{{ detalles.length }} producto{{ detalles.length === 1 ? '' : 's' }}</div></div><strong>{{ currency }} {{ fmtMoney(incidencia.MONTDEV) }}</strong></q-card-section>
          <div class="detail-products" tabindex="0" aria-label="Productos de la incidencia">
            <div v-for="det in detalles" :key="det.ITEMINCD" class="detail-product">
              <span class="product-index">{{ det.ITEMINCD }}</span>
              <div class="product-description">
                <div class="product-code">{{ det.CODPROD }}</div>
                <div class="product-name">{{ det.ARTDES || '—' }}<q-tooltip max-width="400px">{{ det.ARTDES }}</q-tooltip></div>
                <div class="product-meta">{{ det.ARTMAR || 'Sin marca' }} · {{ det.ARTMED }}</div>
                <div class="product-meta">{{ incidencia.ORIGIN === 'ODOO' ? 'Categoría' : 'ABC' }}: {{ det.ARTABC || '—' }}</div>
                <div v-if="det.ODOO" class="product-meta">Stock: {{ det.ODOO.stock }} · Compra: {{ det.ODOO.purchased }}
                  <q-btn v-if="det.ODOO.purchases?.length || det.ODOO.untraced" flat round dense size="xs" icon="mdi-information-outline" :aria-label="`Abastecimiento de ${det.CODPROD}`"><q-menu max-width="360px"><div class="q-pa-md"><OdooSupply :line="det.ODOO" /></div></q-menu></q-btn>
                </div>
                <div v-else-if="det.VALE && det.VALE !== '0' && det.VALE !== '1'" class="product-meta">RQ: {{ det.VALE }} · Cantidad: {{ det.CANTVALE }}</div>
                <div v-else class="product-meta">Abastecido desde stock</div>
              </div>
              <div class="product-amount"><span class="quantity-badge">{{ det.CANTDEV }} <span>{{ det.ARTMED }}</span></span><div>{{ currency }} {{ fmtMoney(det.PRECPROD) }}</div><div class="product-meta">por unidad</div></div>
            </div>
            <div v-if="!detalles.length" class="empty-products"><q-icon name="mdi-package-variant-closed" size="28px" /><div>Sin productos registrados</div></div>
          </div>
        </q-card>

      </div>
    </div>

    <div v-if="!incidencia && !loading" class="text-center text-grey-5 q-py-xl">
      <q-icon name="mdi-alert-circle-outline" size="64px" />
      <div class="text-h6 q-mt-sm">Incidencia no encontrada</div>
    </div>

    <CierreDialog v-model="cierreDialog" :incidencia-id="id" @saved="onCierreSaved" />
    <HistorialDialog v-model="historialDialog" :incidencia="incidencia" />
    <CierreInfoDialog v-model="cierreInfoDialog" :incidencia="incidencia" />

    <q-dialog v-model="editarResponsable" persistent>
      <q-card style="min-width: 380px; border-radius: 14px">
        <q-card-section class="detail-section-title" style="border-radius: 14px 14px 0 0; cursor: move" @mousedown.prevent="onHeaderMouseDown">
          <div class="row items-center">
            <q-icon name="mdi-account-edit" size="sm" class="q-mr-sm" />
            <span class="text-weight-bold">Cambiar Responsable</span>
            <q-space />
            <q-btn flat dense icon="mdi-close" v-close-popup />
          </div>
        </q-card-section>
        <q-card-section class="q-pt-md">
          <q-select v-model="nuevoResponsable" :options="store.usuarios" label="Nuevo responsable" outlined dense autofocus hide-bottom />
        </q-card-section>
        <q-card-section class="bg-grey-2 q-py-sm" style="border-radius: 0 0 14px 14px">
          <div class="row justify-end q-gutter-sm">
            <q-btn label="Cancelar" flat v-close-popup class="dialog-cancel-btn" no-caps />
            <q-btn label="Guardar" unelevated @click="guardarResponsable" class="dialog-save-btn" no-caps />
          </div>
        </q-card-section>
      </q-card>
    </q-dialog>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useIncidentStore } from 'stores/incident'
import { useAuthStore } from 'stores/auth'
import { useOdooStore } from 'stores/odoo'
import { useQuasar } from 'quasar'
import { fmtFecha, fmtMoney } from 'src/helpers/format'
import { useDraggable } from 'src/composables/useDraggable'
import CierreDialog from './CierreDialog.vue'
import HistorialDialog from './HistorialDialog.vue'
import CierreInfoDialog from './CierreInfoDialog.vue'
import OdooDocuments from 'src/components/OdooDocuments.vue'
import OdooSupply from 'src/components/OdooSupply.vue'

const $q = useQuasar()
const auth = useAuthStore()
const odoo = useOdooStore()
const { onHeaderMouseDown } = useDraggable()

const route = useRoute()
const store = useIncidentStore()
const id = route.params.id
const incidencia = ref(null)
const detalles = ref([])
const currency = computed(() => incidencia.value?.ODOO?.currency || (Number(incidencia.value?.MONEDA) === 1 ? 'USD' : 'PEN'))
const loading = ref(true)
const documentWarning = ref('')
const cierreDialog = ref(false)
const historialDialog = ref(false)
const cierreInfoDialog = ref(false)
const editarResponsable = ref(false)
const nuevoResponsable = ref('')
const downloadingEvidence = ref(null)
const openingEvidence = ref(null)
const deletingAttachment = ref(null)
const uploadingAttachments = ref(false)
const attachmentFiles = ref(null)
const canManageClosedAttachments = computed(()=>incidencia.value?.ESTADOINCD==='21' && (auth.isAdmin || auth.usuario===incidencia.value?.USRENC))
const canDeleteAttachments = computed(()=>['22','34'].includes(incidencia.value?.ESTADOINCD) || canManageClosedAttachments.value)
const canAddAttachments = computed(()=>canDeleteAttachments.value)
const blockedAttachmentExtensions=new Set(['exe','com','bat','cmd','msi','msp','scr','pif','cpl','jar','ps1','psm1','vbs','vbe','js','jse','wsf','wsh','hta','reg','lnk','scf','sh','bash','apk','app','dmg','iso'])

function formatFileSize(value) {
  const bytes=Number(value || 0)
  return bytes >= 1024*1024 ? `${(bytes/1024/1024).toFixed(1)} MB` : `${Math.max(1,Math.round(bytes/1024))} KB`
}

function fileTypeIcon(type='') {
  if(type==='application/pdf')return 'mdi-file-pdf-box'
  if(type.startsWith('video/'))return 'mdi-file-video-outline'
  if(type==='application/vnd.ms-outlook'||type==='message/rfc822')return 'mdi-email-outline'
  if(type.startsWith('image/'))return 'mdi-file-image-outline'
  if(type.includes('sheet')||type.includes('excel'))return 'mdi-file-excel-outline'
  if(type.includes('word'))return 'mdi-file-word-outline'
  return 'mdi-file-document-outline'
}

function cleanRemoteError(error){return String(error?.message||error).replace(/^Error invoking remote method '[^']+':\s*/,'').replace(/^Error:\s*/,'')}

async function uploadAttachments(files) {
  const selected=Array.from(files||[]);attachmentFiles.value=null
  if(!selected.length)return
  const existing=incidencia.value.EVIDENCE||[]
  if(existing.length+selected.length>5){$q.notify({type:'warning',message:'La incidencia puede tener como máximo 5 archivos.'});return}
  let total=existing.reduce((sum,file)=>sum+Number(file.FILE_SIZE||0),0)
  for(const file of selected){
    const extension=file.name.includes('.')?file.name.split('.').pop().toLowerCase():''
    if(!extension||blockedAttachmentExtensions.has(extension)){$q.notify({type:'warning',message:`${file.name}: formato no seguro para adjuntar.`});return}
    const isVideo=file.type.startsWith('video/')||['mp4','mov','avi','mkv','webm','wmv','m4v'].includes(extension)
    const max=isVideo?25*1024*1024:10*1024*1024
    if(!file.size||file.size>max){$q.notify({type:'warning',message:`${file.name}: excede el tamaño permitido.`});return}
    total+=file.size
  }
  if(total>50*1024*1024){$q.notify({type:'warning',message:'Los archivos no pueden superar 50 MB en total.'});return}
  uploadingAttachments.value=true
  try{
    const payload=await Promise.all(selected.map(async file=>({name:file.name,type:file.type||'application/octet-stream',data:new Uint8Array(await file.arrayBuffer())})))
    await odoo.addEvidence(Number(id),payload)
    incidencia.value.EVIDENCE=await odoo.listEvidence(Number(id))
    $q.notify({type:'positive',message:'Archivos agregados correctamente.'})
  }catch(error){$q.notify({type:'negative',message:cleanRemoteError(error),timeout:7000})}
  finally{uploadingAttachments.value=false}
}

function deleteAttachment(file) {
  $q.dialog({title:'Eliminar archivo',message:`¿Desea eliminar ${file.FILE_NAME}?`,cancel:true,persistent:true}).onOk(async()=>{
    deletingAttachment.value=file.ID
    try{
      await odoo.deleteEvidence(Number(id),Number(file.ID))
      incidencia.value.EVIDENCE=await odoo.listEvidence(Number(id))
      $q.notify({type:'positive',message:'Archivo eliminado.'})
    }catch(error){$q.notify({type:'negative',message:cleanRemoteError(error),timeout:7000})}
    finally{deletingAttachment.value=null}
  })
}

async function downloadEvidence(file) {
  downloadingEvidence.value=file.ID
  try { await odoo.downloadEvidence({id:Number(id),evidenceId:Number(file.ID)}) }
  catch(err) { $q.notify({type:'negative',message:err.message || 'No se pudo descargar la evidencia.'}) }
  finally { downloadingEvidence.value=null }
}

async function openEvidence(file) {
  openingEvidence.value=file.ID
  try { await odoo.openEvidence({id:Number(id),evidenceId:Number(file.ID)}) }
  catch(err) { $q.notify({type:'negative',message:cleanRemoteError(err)||'No se pudo abrir el adjunto.',timeout:7000}) }
  finally { openingEvidence.value=null }
}

const fmtFactura = computed(() => {
  if (!incidencia.value) return ''
  const d = incidencia.value
  return d.PDTDOC && d.PDFABO ? `${d.PDTDOC}-${d.PDFABO}` : (d.PDTDOC || d.PDFABO || '—')
})

const estadoMap = {
  '22': { label: 'Pendiente', color: 'orange' },
  '34': { label: 'En Proceso', color: 'teal' },
  '21': { label: 'Atendida', color: 'green' },
  '37': { label: 'Anulada', color: 'red' },
}

const estadoColor = computed(() => {
  return estadoMap[incidencia.value?.ESTADOINCD]?.color || 'grey'
})

function getEstadoLabel(estado) {
  return estadoMap[estado]?.label || estado
}

onMounted(async () => {
  try {
    const data = await store.visualizar(id)
    if (!data.header) {
      $q.notify({ type: 'warning', message: 'No se encontraron datos para esta incidencia' })
      return
    }
    incidencia.value = data.header
    documentWarning.value = data.warning || ''
    detalles.value = data.details || []
  } catch (err) {
    $q.notify({ type: 'negative', message: 'Error al cargar detalle: ' + (err.message || err), timeout: 10000 })
  } finally {
    loading.value = false
  }
})

function openCierre() {
  cierreDialog.value = true
}

function openHistorial() {
  historialDialog.value = true
}

function openCierreInfo() {
  cierreInfoDialog.value = true
}

async function onCierreSaved() {
  cierreDialog.value = false
  const data = await store.visualizar(id)
  incidencia.value = data.header
  detalles.value = data.details || []
  $q.notify({ type: 'positive', message: 'Incidencia cerrada correctamente' })
}

async function iniciarAtencion() {
  try {
    await store.iniciarAtencion(id, auth.usuario)
    incidencia.value.ESTADOINCD = '34'
    $q.notify({ type: 'positive', message: 'Atención iniciada', timeout: 2000 })
  } catch (err) {
    $q.notify({ type: 'negative', message: 'Error al iniciar atención' })
  }
}

async function reabrirIncidencia() {
  try {
    await store.reabrirIncidencia(id, auth.usuario)
    incidencia.value.ESTADOINCD = '22'
    $q.notify({ type: 'positive', message: 'Incidencia devuelta a Pendiente', timeout: 2000 })
  } catch (err) {
    $q.notify({ type: 'negative', message: 'Error al revertir estado' })
  }
}

async function guardarResponsable() {
  if (!nuevoResponsable.value) return
  try {
    await store.asignarResponsable(id, nuevoResponsable.value, auth.usuario)
    incidencia.value.USRENC = nuevoResponsable.value
    editarResponsable.value = false
    $q.notify({ type: 'positive', message: 'Responsable actualizado' })
  } catch (err) {
    $q.notify({ type: 'negative', message: 'Error al cambiar responsable' })
  }
}
</script>

<style scoped>
.incident-detail { --origin-color:#668444; --origin-icon:#536f34; --origin-soft:#eaf0dc; container-type:inline-size; box-sizing:border-box; width:100%; max-width:1400px; margin:auto; position:relative; height:100dvh; min-height:0; overflow-x:hidden; overflow-y:scroll; scrollbar-gutter:stable; overscroll-behavior:contain; display:flex; flex-direction:column; color:#2c382e; }
.incident-detail::-webkit-scrollbar { width:10px; }
.incident-detail::-webkit-scrollbar-track { background:#f0f3eb; }
.incident-detail::-webkit-scrollbar-thumb { background:#a8b796; border:2px solid #f0f3eb; border-radius:8px; }
.incident-detail::-webkit-scrollbar-thumb:hover { background:#82966b; }
.incident-detail.detail-origin-odoo { --origin-color:#d96f4c; --origin-icon:#b8583b; --origin-soft:#fff0e9; }
.detail-heading { flex-shrink:0; gap:12px; flex-wrap:wrap; }
.detail-body { display:grid; grid-template-columns:minmax(0,5fr) minmax(0,7fr); align-items:start; gap:16px; flex:none; min-height:0; overflow:visible; padding-bottom:8px; }
.detail-main { min-height:0; align-self:start; overflow:visible; }
.panel-heading { flex-shrink:0; display:flex; align-items:center; gap:8px; min-height:48px; padding:12px 16px; background:#f5f7f2; border-bottom:1px solid #e4e9df; color:#3d4d34; font-size:13px; font-weight:600; }
.panel-heading .q-icon { font-size:18px; color:#768664; }
.detail-main-content { min-height:0; overflow:visible; }
.incident-detail .detail-main-content :deep(.q-card) { margin-bottom:0; }
.detail-main-content .incident-reason { max-height:none; overflow:visible; padding-top:8px; font-size:13px; }
.detail-main-content .contact-details { padding-top:8px; }
.products-card > .detail-section-title { min-height:48px; }
.detail-sidebar { display:flex; flex-direction:column; min-height:0; gap:14px; overflow:visible; }
.products-card { min-height:300px; max-height:calc(100dvh - 350px); display:flex; flex-direction:column; }
.products-card > .detail-section-title, .products-card > .detail-total { flex-shrink:0; }
.overview { display:grid; grid-template-columns:minmax(0,3fr) minmax(0,2fr); flex-shrink:0; border:1px solid #dbe3d5; border-left:4px solid var(--origin-color); border-radius:12px; background:#fff; margin-bottom:16px; overflow:hidden; box-shadow:0 5px 16px rgba(57,75,43,.07); }
.overview-general, .overview-contact { padding:12px 16px; }
.overview-contact { border-left:1px solid #e2e8dc; background:#f8faf5; }
.overview-heading { display:flex; align-items:center; gap:9px; min-height:32px; font-size:12px; font-weight:700; margin-bottom:10px; color:#2f4028; }
.overview-heading > .q-icon { display:inline-grid; place-items:center; flex:0 0 32px; width:32px; height:32px; border-radius:9px; color:var(--origin-icon); background:var(--origin-soft); font-size:18px; }
.overview-fields { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:9px 16px; }
.overview-fields .wide-field { grid-column:span 2; }
.contact-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px 16px; }
.overview span:not(.q-icon), .overview-reason > span { display:block; color:#808a78; font-size:10px; margin-bottom:2px; }
.overview strong { display:block; font-size:12px; font-weight:500; line-height:1.4; overflow-wrap:anywhere; }
.overview small { font-size:10px; color:#86907f; }
.overview-reason { grid-column:1/-1; display:flex; align-items:baseline; gap:12px; background:#fff; border-top:1px solid #dfe6d9; padding:11px 16px; font-size:12px; }
.overview-reason > div { white-space:pre-wrap; max-height:48px; overflow:auto; overflow-wrap:anywhere; flex:1; }
.detail-main-content :deep(.documents-heading) { min-height:48px; padding:10px 14px; }
.detail-main-content :deep(.documents-heading) { background:#fff; border-bottom:1px solid #dfe6d9; border-left:4px solid var(--origin-color); }
.detail-main-content :deep(.documents-label) { display:flex; align-items:center; color:#2f4028; }
.detail-main-content :deep(.documents-label .q-icon) { display:inline-grid; place-items:center; width:32px; height:32px; margin-right:9px; border-radius:9px; color:var(--origin-icon); background:var(--origin-soft); font-size:18px; }
.detail-main-content :deep(.download-oc) { background:var(--origin-color); }
.detail-main-content :deep(.q-col-gutter-md) { margin-top:-10px; }
.detail-main-content :deep(.q-col-gutter-md > div) { padding-top:10px; }
.detail-main-content :deep(.q-card__section) { font-size:12px; }
.detail-main-content :deep(.text-caption) { font-size:10px; line-height:1.4; }
.detail-title { font-size:22px; font-weight:700; letter-spacing:-.5px; }
.origin-badge { min-width:52px; padding:4px 8px; justify-content:center; border-radius:4px; color:#fff; font-size:9px; font-weight:700; letter-spacing:.5px; box-shadow:0 1px 2px rgba(38,51,34,.14); }
.origin-badge.origin-speed { background:#668444; }
.origin-badge.origin-odoo { background:#d96f4c; }
.detail-stage-badge { padding:4px 8px; border-radius:8px; font-size:9px; font-weight:700; text-transform:uppercase; }
.detail-stage-badge.stage-pre { color:#76501d; background:#f7e5b8; }
.detail-stage-badge.stage-post { color:#405b2e; background:#e5edd9; }
.count-badge { background:var(--origin-soft); color:var(--origin-icon); }
.detail-actions { display:flex; align-items:center; flex-wrap:wrap; gap:6px; }
.detail-back-btn { color:#536746; background:#edf2e7; }
.detail-action { min-height:38px; padding:0 13px; border-radius:8px; font-size:12px; }
.detail-action :deep(.q-btn__content) { flex-wrap:nowrap; gap:6px; white-space:nowrap; }
.action-start { color:#fff; background:var(--origin-color); }
.action-reopen { color:#61794a; background:#f8faf5; }
.action-close { color:#fff; background:var(--origin-color); }
.action-view-close { color:var(--origin-color); background:#fff; }
.action-history { color:#64725d; background:#fff; }
.dialog-cancel-btn { min-width:88px; height:38px; color:#687263; border-radius:7px; }
.dialog-save-btn { min-width:104px; height:38px; color:#fff; background:#58773b; border-radius:7px; }
.incident-detail :deep(.q-card) { border-color:#dbe3d5; border-radius:12px; overflow:hidden; background:#fff; box-shadow:0 5px 16px rgba(57,75,43,.07); }
.detail-section-title { min-height:54px; display:flex; align-items:center; padding:9px 14px; background:#fff; color:#2f4028; border-bottom:1px solid #dfe6d9; border-left:4px solid var(--origin-color); font-size:13px; font-weight:700; }
.detail-section-title > .q-icon { display:inline-grid; place-items:center; flex:0 0 32px; width:32px; height:32px; margin-right:9px !important; border-radius:9px; color:var(--origin-icon); background:var(--origin-soft); font-size:18px; }
.incident-detail :deep(.text-body2) { overflow-wrap:anywhere; }
.evidence-type-icon,.evidence-download-btn { color:var(--origin-color); }
.currency-chip { color:var(--origin-icon); background:var(--origin-soft); font-weight:600; }
.evidence-card { margin-top:14px; margin-bottom:14px !important; border-color:#dbe3d5 !important; background:#fff; }
.evidence-card > .detail-section-title { min-height:54px; padding:9px 14px; border-left:4px solid var(--origin-color); background:#fff; }
.evidence-card > .q-list { padding:6px 10px; background:#fff; }
.evidence-card :deep(.q-item) { min-height:52px; padding:8px 6px; border-radius:8px; }
.evidence-card :deep(.q-item:hover) { background:#fbfcf8; }
.evidence-card > .q-card__section:last-child:not(.detail-section-title) { padding:14px 16px; }
.attachment-editor { display:flex; align-items:center; gap:10px; padding:9px 12px; border-bottom:1px solid #e5e9e1; background:#fbfcf9; }
.attachment-picker { flex:1; min-height:42px; padding:0 10px; border:1px dashed #bcc9b0; border-radius:8px; background:#fff; }
.attachment-picker :deep(.q-field__control),.attachment-picker :deep(.q-field__marginal) { min-height:40px; height:40px; }
.attachment-picker :deep(.q-field__native) { color:var(--origin-icon); font-size:11px; font-weight:600; }
.attachment-picker :deep(.q-icon) { color:var(--origin-color); }
.attachment-editor > span { max-width:170px; color:#818a7a; font-size:9px; line-height:1.35; }
.attachment-delete-btn { color:#a25b4e; }
.incident-reason { white-space:pre-wrap; overflow-wrap:anywhere; font-size:14px; line-height:1.7; max-height:220px; overflow-y:auto; }
.detail-products { flex:1; min-height:0; overflow-y:auto; overscroll-behavior:contain; scrollbar-gutter:stable; }
.detail-product { display:grid; grid-template-columns:18px minmax(0,1fr) auto; gap:10px; padding:14px 12px; border-bottom:1px solid #edf0e8; }
.product-index { font-size:11px; color:#8a9482; }
.product-code { color:var(--origin-icon); font-size:11px; font-weight:600; }
.product-name { font-size:12px; font-weight:600; line-height:1.5; margin:3px 0; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; }
.product-meta { color:#798472; font-size:11px; line-height:1.7; }
.product-amount { text-align:right; font-size:12px; padding-top:3px; font-variant-numeric:tabular-nums; }
.quantity-badge { display:block; color:#fff; background:var(--origin-color); border-radius:6px; padding:4px 8px; font-weight:700; margin-bottom:6px; }
.quantity-badge span { font-size:10px; font-weight:400; }
.detail-total { display:flex; justify-content:space-between; align-items:center; gap:12px; background:#fff; border-bottom:1px solid #e1e7d8; padding:14px 16px; }
.detail-total strong { color:var(--origin-color); font-size:22px; white-space:nowrap; }
.contact-details { font-size:13px; overflow-wrap:anywhere; }
.empty-products { padding:40px 20px; text-align:center; color:#8a9582; line-height:2; }
@container (max-width:1100px) { .overview-fields { grid-template-columns:repeat(3,minmax(0,1fr)); } .detail-body { grid-template-columns:minmax(0,1fr) minmax(340px,1fr); } }
@container (max-width:850px) { .overview { grid-template-columns:1fr; } .overview-contact { border-left:0; border-top:1px solid #e8ece3; } .overview-fields { grid-template-columns:repeat(2,minmax(0,1fr)); } .detail-body { flex:none; display:block; overflow-y:auto; } .detail-main { overflow:hidden; } .detail-main-content { overflow:visible; } .detail-sidebar { overflow:visible; margin-top:16px; } .products-card { flex:none; height:360px; } }
@media(max-width:900px) { .incident-detail { overflow-y:scroll; } .products-card { max-height:420px; } }
@media(max-width:599px) { .incident-detail { padding:16px; } .detail-actions { width:100%; } .detail-total { flex-wrap:wrap; } .detail-product { grid-template-columns:minmax(0,1fr) auto; } .product-index { display:none; } }
</style>
