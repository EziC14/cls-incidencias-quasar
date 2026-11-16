<template>
  <q-dialog v-model="visible" persistent>
    <q-card class="close-dialog">
      <q-card-section class="close-header" @mousedown.prevent="onHeaderMouseDown">
        <div class="close-icon"><q-icon name="mdi-check-circle-outline" /></div>
        <div><div class="close-title">Cerrar incidencia</div><div class="close-subtitle">Complete la solución aplicada antes de finalizar.</div></div>
        <q-space /><q-btn flat round dense icon="mdi-close" aria-label="Cerrar" :disable="guardando" @click="visible=false" />
      </q-card-section>
      <q-card-section class="close-content">
        <q-card flat bordered class="resolution-card">
          <section class="result-panel">
            <div class="panel-heading"><q-icon name="mdi-clipboard-check-outline" /><strong>Resultado de la atención</strong><span class="date-chip"><q-icon name="mdi-calendar-blank-outline" /> {{ fecha }}</span></div>
            <div class="panel-content">
              <q-select v-model="tipoInc" :options="store.tipos" option-value="IDTIPO" option-label="DESCTIPO" outlined dense emit-value map-options hide-bottom-space label="Tipo de incidencia real *" />
              <q-input v-model="motivo" outlined type="textarea" rows="4" maxlength="200" counter hide-bottom-space label="Motivo de cierre *" class="reason-field" />
            </div>
          </section>
          <section class="attachment-section">
            <div class="panel-heading"><q-icon name="mdi-paperclip" /><strong>Adjuntos</strong><q-badge class="count-badge">{{ evidenceFiles.length }}</q-badge><span class="optional-label">Opcional</span></div>
            <div class="panel-content evidence-content">
              <q-file v-model="pendingFiles" multiple append borderless
                class="file-picker" :display-value="evidenceFiles.length ? 'Agregar más archivos' : 'Seleccionar archivos'" @update:model-value="addFiles">
                <template #prepend><div class="upload-icon"><q-icon name="mdi-cloud-upload-outline" /></div></template>
                <template #append><q-icon name="mdi-plus-circle-outline" /></template>
                <template #hint>Arrastre archivos aquí o haga clic para buscarlos</template>
              </q-file>
              <div v-if="evidenceFiles.length" class="file-list">
                <div v-for="(file,index) in evidenceFiles" :key="`${file.name}-${file.lastModified}`" class="file-item">
                  <q-icon :name="fileIcon(file)" class="file-icon" />
                  <div class="file-data"><strong>{{ file.name }}</strong><span>{{ formatFileSize(file.size) }}</span></div>
                  <q-btn flat round dense size="sm" icon="mdi-close" aria-label="Quitar archivo" @click.stop="removeFile(index)" />
                </div>
              </div>
              <div class="file-help"><q-icon name="mdi-information-outline" /> 5 archivos · documentos y correos 10 MB · videos 25 MB</div>
            </div>
          </section>
        </q-card>
      </q-card-section>
      <q-separator />
      <q-card-actions align="right" class="close-actions">
        <q-btn flat no-caps label="Cancelar" class="cancel-btn" :disable="guardando" @click="visible=false" />
        <q-btn unelevated no-caps icon="mdi-check" label="Cerrar incidencia" class="save-btn" :loading="guardando" @click="guardar" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { ref, watch, onMounted } from 'vue'
import { useIncidentStore } from 'stores/incident'
import { date, useQuasar } from 'quasar'
import { useDraggable } from 'src/composables/useDraggable'

const $q=useQuasar()
const props=defineProps({modelValue:Boolean,incidenciaId:[String,Number]})
const emit=defineEmits(['update:modelValue','saved'])
const store=useIncidentStore()
const visible=ref(props.modelValue)
const {onHeaderMouseDown}=useDraggable()
const tipoInc=ref(null),motivo=ref(''),fecha=ref(''),guardando=ref(false),pendingFiles=ref([]),evidenceFiles=ref([])
const blockedExtensions=new Set(['exe','com','bat','cmd','msi','msp','scr','pif','cpl','jar','ps1','psm1','vbs','vbe','js','jse','wsf','wsh','hta','reg','lnk','scf','sh','bash','apk','app','dmg','iso'])

function resetForm(){tipoInc.value=null;motivo.value='';fecha.value=date.formatDate(Date.now(),'DD/MM/YYYY');pendingFiles.value=[];evidenceFiles.value=[]}
watch(()=>props.modelValue,v=>{visible.value=v;if(v)resetForm()})
watch(visible,v=>emit('update:modelValue',v))
onMounted(()=>store.loadTipos())

function notifyFile(message){$q.notify({type:'warning',message})}
function addFiles(files){
  const incoming=Array.from(files||[]);pendingFiles.value=[]
  for(const file of incoming){
    if(evidenceFiles.value.length>=5){notifyFile('Puede adjuntar como máximo 5 evidencias.');return}
    const extension=file.name.includes('.')?file.name.split('.').pop().toLowerCase():''
    if(!extension||blockedExtensions.has(extension)){notifyFile(`${file.name}: formato no seguro para adjuntar.`);continue}
    const isVideo=file.type.startsWith('video/')||['mp4','mov','avi','mkv','webm','wmv','m4v'].includes(extension)
    const max=isVideo?25*1024*1024:10*1024*1024
    if(!file.size||file.size>max){notifyFile(`${file.name}: supera el máximo de ${isVideo?25:10} MB.`);continue}
    if(evidenceFiles.value.some(saved=>saved.name===file.name&&saved.size===file.size))continue
    if(evidenceFiles.value.reduce((sum,saved)=>sum+saved.size,0)+file.size>50*1024*1024){notifyFile('Las evidencias no pueden superar 50 MB en total.');continue}
    evidenceFiles.value.push(file)
  }
}
function removeFile(index){evidenceFiles.value.splice(index,1)}
function fileIcon(file){const ext=file.name.split('.').pop().toLowerCase();return file.type==='application/pdf'||ext==='pdf'?'mdi-file-pdf-box':file.type.startsWith('video/')?'mdi-file-video-outline':file.type.startsWith('image/')?'mdi-file-image-outline':['msg','eml'].includes(ext)?'mdi-email-outline':file.type.includes('sheet')||file.type.includes('excel')?'mdi-file-excel-outline':file.type.includes('word')?'mdi-file-word-outline':'mdi-file-document-outline'}
function formatFileSize(bytes){return bytes>=1024*1024?`${(bytes/1024/1024).toFixed(1)} MB`:`${Math.max(1,Math.round(bytes/1024))} KB`}
function cleanError(error){return String(error?.message||'No se pudo cerrar la incidencia.').replace(/^Error invoking remote method '[^']+':\s*/,'').replace(/^Error:\s*/,'')}

async function guardar(){
  if(!tipoInc.value||!motivo.value.trim()){$q.notify({type:'warning',message:'Seleccione el tipo e ingrese el motivo de cierre.'});return}
  guardando.value=true
  try{
    const evidence=await Promise.all(evidenceFiles.value.map(async file=>({name:file.name,type:file.type||'application/octet-stream',data:new Uint8Array(await file.arrayBuffer())})))
    await store.cerrarIncidencia({id:props.incidenciaId,tipo:tipoInc.value,motivo:motivo.value.trim(),evidence})
    emit('saved');visible.value=false
  }catch(error){$q.notify({type:'negative',message:cleanError(error),timeout:7000})}
  finally{guardando.value=false}
}
</script>

<style scoped>
.close-dialog{width:min(760px,calc(100vw - 32px));max-width:760px;border-radius:12px;overflow:hidden;color:#2c382e;background:#fff;box-shadow:0 18px 48px rgba(43,60,36,.18)}
.close-header{display:flex;align-items:center;gap:10px;min-height:58px;padding:9px 14px;color:#2f4028;background:#fff;border-bottom:1px solid #dfe6d9;border-left:4px solid #668444;cursor:move}.close-icon{display:grid;place-items:center;width:32px;height:32px;flex:0 0 32px;border-radius:9px;color:#536f34;background:#eaf0dc;font-size:18px}.close-title{font-size:15px;line-height:1.25;font-weight:700}.close-subtitle{margin-top:2px;color:#7d8777;font-size:10px}
.close-content{padding:14px}.resolution-card{display:grid;grid-template-columns:minmax(0,3fr) minmax(310px,2fr);border-color:#dbe3d5!important;border-radius:10px!important;box-shadow:none!important;overflow:hidden}.result-panel,.attachment-section{min-width:0}.attachment-section{border-left:1px solid #e4e9df}.panel-heading{display:flex;align-items:center;gap:7px;min-height:48px;padding:9px 14px;color:#3d4d34;background:#fff;border-bottom:1px solid #e4e9df;font-size:12px}.panel-heading>.q-icon{display:grid;place-items:center;width:30px;height:30px;border-radius:8px;color:#536f34;background:#eaf0dc;font-size:17px}.panel-heading strong{font-weight:700}.date-chip{display:flex;align-items:center;gap:4px;margin-left:auto;padding:4px 8px;border-radius:10px;color:#637257;background:#edf3e7;font-size:9px;font-weight:500}.date-chip>.q-icon{font-size:13px}.count-badge{min-width:20px;justify-content:center;border-radius:10px;color:#536d36;background:#eaf0dc}.optional-label{margin-left:auto;color:#8a9384;font-size:9px}.panel-content{display:grid;gap:12px;padding:14px}.reason-field :deep(textarea){resize:none}
.evidence-content{display:block;padding:12px}.file-picker{min-height:64px;padding:7px 12px;border:2px dashed #c4d2b5;border-radius:9px;background:#fff;transition:.18s ease}.file-picker:hover{border-color:#668444;background:#fbfcf8}.file-picker :deep(.q-field__control),.file-picker :deep(.q-field__marginal){min-height:48px;height:48px}.file-picker :deep(.q-field__native){color:#405431;font-size:11px;font-weight:600}.file-picker :deep(.q-field__append){color:#668444}.upload-icon{display:grid;place-items:center;width:36px;height:36px;border-radius:9px;color:#526e36;background:#eaf0df;font-size:21px}
.file-help{display:flex;align-items:center;gap:4px;margin-top:8px;color:#7d8777;font-size:9px}.file-list{margin-top:9px;max-height:126px;overflow-y:auto;border:1px solid #edf0e9;border-radius:8px}.file-item{display:grid;grid-template-columns:26px minmax(0,1fr) 28px;align-items:center;gap:7px;min-height:43px;padding:5px 7px;border-bottom:1px solid #edf0e9;background:#fff}.file-item:last-child{border-bottom:0}.file-icon{color:#667d4c;font-size:19px}.file-data{min-width:0}.file-data strong,.file-data span{display:block}.file-data strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:10px;font-weight:600}.file-data span{color:#879080;font-size:9px}
.close-actions{min-height:60px;padding:9px 14px;background:#fff;border-top:0}.cancel-btn{min-width:88px;min-height:38px;color:#687263;border-radius:7px}.save-btn{min-width:150px;min-height:38px;color:#fff;background:#58773b;border-radius:7px}
@media(max-width:699px){.resolution-card{grid-template-columns:1fr}.attachment-section{border-left:0;border-top:1px solid #e4e9df}.close-subtitle{display:none}.close-actions{justify-content:stretch}.close-actions .q-btn{flex:1}}
</style>
