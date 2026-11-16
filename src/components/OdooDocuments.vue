<template>
  <q-card flat bordered class="q-mb-md">
    <q-card-section class="documents-heading">
      <div><div class="documents-label"><q-icon name="mdi-file-document-outline" /> {{ heading }}</div><div class="documents-pick">{{ snapshot.pick.name }}</div></div>
      <q-btn v-if="incidentId && snapshot.flow!=='REA' && snapshot.sale.id" label="Descargar OC" icon="mdi-download" unelevated no-caps class="download-oc" :disable="!snapshot.attachment" :loading="downloading" @click="download"><q-tooltip v-if="!snapshot.attachment">La venta todavía no tiene una OC adjunta</q-tooltip></q-btn>
    </q-card-section>
    <q-card-section>
      <div class="row q-col-gutter-md">
        <div v-for="field in fields" :key="field.label" class="col-12 col-sm-6 col-md-4">
          <div class="text-caption text-grey-7">{{ field.label }}</div><div>{{ field.value || 'Pendiente' }}</div>
        </div>
      </div>
      <q-banner v-if="downloadError" class="bg-orange-1 q-mt-sm" rounded>
        {{ downloadError }}
        <template #action><q-btn label="Abrir venta en Odoo" flat color="accent" @click="openSale" /></template>
      </q-banner>
    </q-card-section>
  </q-card>
</template>
<script setup>
import { computed,ref } from 'vue'
import { openURL } from 'quasar'
import { useOdooStore } from 'stores/odoo'
import { fmtFecha,fmtMoney } from 'src/helpers/format'
const props=defineProps({snapshot:{type:Object,required:true},incidentId:[String,Number]})
const store=useOdooStore(),downloading=ref(false),downloadError=ref('')
const heading=computed(()=>props.snapshot.flow==='REA'?'Documentos del traslado':props.snapshot.flow==='VTA_HISTORY'?'Documentos históricos de la entrega':'Documentos de la venta')
const fields=computed(()=>{
  const s=props.snapshot
  if(s.flow==='REA')return [
    {label:'Documento REA',value:s.document?.name||s.sale.name},{label:'PICK',value:s.pick.name},
    {label:'Movimiento final',value:s.transfer?.name||s.out.name},{label:'Destino',value:s.customer.name},
    {label:'Almacén destino',value:s.transfer?.destination},{label:'Fecha programada',value:fmtFecha(s.oc.date)},
    {label:'Fecha de traslado',value:fmtFecha(s.transfer?.date)},{label:'RUC',value:s.customer.ruc},
    {label:'GR',value:s.guide.number||'Sin GR relacionada'},{label:'Fecha GR',value:(s.guide.documentDate||s.guide.date)?fmtFecha(s.guide.documentDate||s.guide.date):''},
    {label:'Factura',value:s.invoice.number||'Sin factura relacionada'},{label:'Fecha factura',value:s.invoice.date?fmtFecha(s.invoice.date):''}
  ]
  if(s.flow==='VTA_HISTORY')return [
    {label:`Venta ${String(s.document?.status||'histórica').toLowerCase()}`,value:s.sale.name},{label:'PICK',value:s.pick.name},{label:'Entrega',value:s.out.name},
    {label:'Cliente',value:s.customer.name},{label:'RUC',value:s.customer.ruc},{label:'Guía',value:s.guide.number},
    {label:'Estado de la guía',value:s.guide.status},{label:'Fecha de entrega',value:fmtFecha(s.guide.date)},
    {label:'Factura',value:s.invoice.number||'Sin factura'}
  ]
  return [
    {label:'Venta',value:s.sale.name},{label:'Entrega',value:s.out.name},{label:'RUC',value:s.customer.ruc},
    {label:'OC del cliente',value:s.oc.number},
    {label:'Fecha de confirmación de la venta',value:fmtFecha(s.oc.date)},
    {label:'Total OC con impuestos',value:s.oc.total==null ? '' : `${s.currency} ${fmtMoney(s.oc.total)}`},
    {label:'Guía',value:s.guide.number},{label:'Fecha de programación del OUT',value:s.guide.date ? fmtFecha(s.guide.date):''},
    {label:'Factura',value:s.invoice.number},{label:'Fecha de factura',value:s.invoice.date ? fmtFecha(s.invoice.date):''}
  ]
})
async function download(){downloading.value=true;downloadError.value='';try{await store.download({id:Number(props.incidentId)})}catch(e){downloadError.value=e.message}finally{downloading.value=false}}
function openSale(){if(props.snapshot.sale?.id)openURL(`https://erp.lasirena.com.pe/web#id=${Number(props.snapshot.sale.id)}&model=sale.order&view_type=form`)}
</script>


<style scoped>
.documents-heading { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; padding:12px 16px; background:#f5f7f2; border-bottom:1px solid #e4e9df; }
.documents-label { font-size:13px; font-weight:600; color:#3d4d34; }
.documents-label .q-icon { font-size:18px; margin-right:5px; color:#768664; }
.documents-pick { font-size:11px; color:#7b8672; margin:4px 0 0 25px; }
.download-oc { background:#526e36; color:white; border-radius:7px; font-size:12px; }
.q-card { font-size:13px; overflow-wrap:anywhere; }
</style>
