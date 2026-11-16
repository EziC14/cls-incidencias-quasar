<template>
  <div class="q-pa-lg atc-page">
    <div class="register-heading q-mb-sm"><div class="text-h6 text-weight-bold">{{ pageTitle }}</div><div class="text-caption text-grey-7">{{ pageSubtitle }}</div></div>
    <q-banner v-if="error" class="bg-red-1 text-negative q-mb-sm" rounded role="alert">{{ error }}</q-banner>
    <q-banner v-if="snapshot?.flow==='VTA_HISTORY'" class="historical-warning q-mb-sm" rounded><q-icon name="mdi-history" class="q-mr-sm" />La venta está {{ snapshot.document?.status?.toLowerCase() }} en Odoo. Se usarán los movimientos y precios históricos conservados en el PICK.</q-banner>
    <q-banner v-if="odoo.status && !odoo.status.ready" class="bg-orange-1 q-mb-sm">El registro no está disponible hasta completar la preparación de la base de incidencias.</q-banner>
    <q-banner v-if="odoo.status && !odoo.status.configured" class="bg-orange-1 q-mb-sm">No se pudo establecer la conexión con Odoo. Contacte al administrador.</q-banner>
    <div class="lookup-bar">
      <div class="lookup-heading"><q-icon name="mdi-magnify" /><div><strong>{{ searchTitle }}</strong><span>{{ searchSubtitle }}</span></div></div>
      <div class="pick-search-fields">
        <q-input v-model="warehouse" label="Almacén" maxlength="2" outlined dense stack-label :disable="busy" @keydown.enter.prevent="search" />
        <q-input model-value="PICK" readonly label="Operación" outlined dense stack-label />
        <q-input v-model="number" label="Correlativo" maxlength="5" inputmode="numeric" outlined dense stack-label :disable="busy" @keydown.enter.prevent="search" />
        <q-btn label="Buscar" aria-label="Buscar PICK" icon="mdi-magnify" class="primary-action" unelevated no-caps :loading="searching" :disable="saving" @click="search" />
      </div>
    </div>
    <q-form @submit="save" class="registration-layout">
      <div class="col-12 col-md-5 form-column">
        <q-card v-if="snapshot" flat bordered class="pick-summary-card">
          <q-card-section class="section-title"><q-icon name="mdi-truck-delivery" /><span>Datos del PICK</span><q-space /><strong class="pick-name">{{ snapshot.pick.name }}</strong></q-card-section>
          <q-card-section class="pick-fields">
            <div v-for="field in documentFields" :key="field.label" :class="{'wide-field':field.label==='Cliente'}"><span>{{ field.label }}</span><strong>{{ field.value || '—' }}</strong></div>
          </q-card-section>
        </q-card>
        <q-card flat bordered class="incident-form-card">
          <q-card-section class="section-title"><q-icon name="mdi-format-list-bulleted" /> Datos de Incidencia</q-card-section>
          <q-card-section class="row q-col-gutter-sm">
            <q-input :model-value="snapshot?.seller.code || ''" label="Cód. Vendedor" readonly outlined dense class="col-4" />
            <q-input :model-value="snapshot?.seller.name || ''" label="Vendedor" readonly outlined dense class="col-8" />
            <q-select v-model="form.type" :options="incident.tipos" option-value="IDTIPO" option-label="DESCTIPO" emit-value map-options label="Tipo de incidencia" outlined dense class="col-12 col-sm-4" :disable="busy" :rules="[v=>!!v || 'Seleccione un tipo']" hide-bottom-space />
            <q-input :model-value="fmtFecha(form.date)" label="Fecha de registro" outlined dense class="col-6 col-sm-4" readonly />
            <q-select v-model="form.responsible" :options="users" label="Responsable" outlined dense class="col-6 col-sm-4" :disable="busy" :rules="[v=>!!v || 'Seleccione responsable']" hide-bottom-space />
          </q-card-section>
        </q-card>
        <q-card flat bordered class="contact-form-card">
          <q-card-section class="section-title"><q-icon name="mdi-account" /> Datos de Contacto</q-card-section>
          <q-card-section class="row q-col-gutter-sm">
            <q-input v-model="form.contact.name" label="Contacto" maxlength="150" outlined dense class="col-12 col-sm-4" :disable="busy" autocomplete="off" />
            <q-input v-model="form.contact.phone" label="Teléfono" mask="### ### ###" unmasked-value outlined dense class="col-6 col-sm-4" :disable="busy" autocomplete="off" />
            <q-input v-model="form.contact.email" label="Correo" maxlength="80" outlined dense class="col-6 col-sm-4" :disable="busy" autocomplete="off" />
            <q-input v-model="form.contact.address" label="Dirección" maxlength="150" outlined dense class="col-12" :disable="busy" autocomplete="off" />
          </q-card-section>
        </q-card>
        <q-card flat bordered class="reason-evidence-card">
          <q-card-section class="section-title reason-title"><q-icon name="mdi-text" /> Motivo de Incidencia</q-card-section>
          <q-card-section class="reason-content"><q-input v-model="form.reason" label="Describa el motivo" type="textarea" rows="2" maxlength="800" counter outlined dense :disable="busy" :rules="[v=>!!v?.trim() || 'Ingrese el motivo']" /></q-card-section>
          <q-separator />
          <q-card-section class="subsection-title evidence-heading"><div><q-icon name="mdi-paperclip" /> Evidencias <q-badge class="count-badge q-ml-xs">{{ evidenceFiles.length }}</q-badge></div><span>Opcional</span></q-card-section>
          <q-card-section class="evidence-content">
            <q-file v-model="evidenceFiles" multiple append accept=".pdf,.mp4,image/jpeg,image/png,image/webp,video/mp4" borderless dense class="evidence-dropzone" :display-value="evidenceFiles.length ? 'Agregar más archivos' : 'Seleccionar archivos'" :disable="busy" :max-files="5" @update:model-value="validateEvidenceSelection" @rejected="onEvidenceRejected">
              <template #prepend><div class="evidence-upload-icon"><q-icon name="mdi-cloud-upload-outline" /></div></template>
              <template #append><q-icon name="mdi-plus-circle-outline" color="secondary" /></template>
              <template #hint>Arrastre archivos aquí o haga clic para buscarlos</template>
            </q-file>
            <div v-if="evidenceFiles.length" class="evidence-list"><div v-for="(file,index) in evidenceFiles" :key="`${file.name}-${file.size}-${index}`" class="evidence-file"><q-icon :name="evidenceIcon(file)" class="evidence-file-icon" /><div class="evidence-file-info"><div>{{ file.name }}</div><span>{{ formatEvidenceSize(file.size) }} · {{ evidenceLabel(file) }}</span></div><q-btn flat round dense size="sm" icon="mdi-close" class="evidence-remove" :aria-label="`Quitar ${file.name}`" @click.stop="removeEvidence(index)" /></div></div>
            <div class="evidence-limits"><q-icon name="mdi-information-outline" /> 5 archivos máximo · imágenes/PDF 10 MB · MP4 25 MB</div>
          </q-card-section>
        </q-card>
      </div>
      <div class="col-12 col-md-7 product-column">
        <q-card flat bordered class="product-card available-card q-mb-sm">
          <q-card-section class="section-title products-toolbar"><div><q-icon name="mdi-package-variant" /><span>Items del PICK</span><q-badge class="count-badge">{{ available.length }}</q-badge></div><div class="product-actions-compact"><q-btn label="Seleccionar todos" icon="mdi-checkbox-multiple-marked-outline" flat dense no-caps class="select-all-btn" :disable="busy || !available.length" @click="selectAll" /><q-btn label="Agregar" icon="mdi-plus" unelevated dense no-caps class="primary-action add-products-btn" :disable="busy || !available.some(l=>l.selected)" @click="addSelected" /></div></q-card-section>
          <div class="product-scroll"><div v-if="!available.length" class="product-empty">{{ snapshot ? 'Todos los productos fueron agregados.' : `Busque un PICK ${isPreDelivery ? 'pendiente' : 'finalizado'} para cargar sus productos.` }}</div><q-list separator><q-item v-for="line in available" :key="line.key" tag="label" class="available-product"><q-item-section side><q-checkbox v-model="line.selected" :disable="busy" :aria-label="`Seleccionar ${line.code}`" /></q-item-section><q-item-section><q-item-label class="product-code">{{ line.code }} <q-badge v-if="line.reversed" class="reversed-badge">Venta cancelada</q-badge></q-item-label><q-item-label class="product-name">{{ line.name }}</q-item-label><q-item-label caption>Categoría: {{ line.category }} · Marca: {{ line.brand }}</q-item-label></q-item-section><q-item-section side class="product-values"><strong>{{ line.quantity }} {{ line.unit }}</strong><span>{{ snapshot?.currency }} {{ fmtMoney(line.unitPrice) }}</span><q-btn v-if="line.purchases?.length || line.untraced" flat round dense size="sm" icon="mdi-information-outline"><q-menu max-width="360px"><div class="q-pa-md"><OdooSupply :line="line" /></div></q-menu></q-btn></q-item-section></q-item></q-list></div>
        </q-card>
        <q-card flat bordered class="product-card selected-card">
          <q-card-section class="section-title"><q-icon name="mdi-clipboard-check-outline" /> Productos Seleccionados ({{ selected.length }})</q-card-section>
          <div class="product-scroll selected-scroll"><div v-if="!selected.length" class="product-empty">Agregue los artículos que presentan la incidencia.</div><div v-for="(line,index) in selected" :key="line.key" class="selected-product"><div class="selected-index">{{ index+1 }}</div><div class="selected-info"><div class="product-code">{{ line.code }} <q-badge v-if="line.reversed" class="reversed-badge">Venta cancelada</q-badge></div><div class="product-name">{{ line.name }}</div><div class="product-caption">{{ snapshot?.currency }} {{ fmtMoney(line.unitPrice) }} con impuestos · {{ isPreDelivery ? 'Previsto' : 'Movido' }}: {{ line.quantity }} {{ line.unit }}</div></div><div class="selected-quantity"><span>Cantidad afectada</span><q-input v-model.number="line.affected" type="number" min="0.001" :max="line.quantity" step="0.001" outlined dense hide-bottom-space input-class="text-center text-weight-bold" :disable="busy" :rules="[v=>Number(v)>0 && Number(v)<=line.quantity || `Máx. ${line.quantity}`]" /><small>Máx. {{ line.quantity }}</small></div><q-btn flat round dense icon="mdi-trash-can-outline" class="remove-product" :disable="busy" :aria-label="`Quitar ${line.code}`" @click="line.added=false;line.selected=false" /></div></div>
          <q-card-section class="product-total"><div><strong>Total de la incidencia</strong><span>{{ selected.length }} producto{{ selected.length===1?'':'s' }} · Incluye impuestos</span></div><div>{{ snapshot?.currency || '' }} {{ fmtMoney(total) }}</div></q-card-section>
        </q-card>
        <div class="registration-actions"><q-btn label="Nuevo registro" icon="mdi-refresh" outline no-caps class="new-record-btn" :disable="busy" @click="clear" /><q-btn type="submit" label="Registrar incidencia" icon="mdi-check" unelevated no-caps class="primary-action submit-incident-btn" :loading="saving" :disable="searching || !odoo.status?.ready || !selected.length" /></div>
      </div>
    </q-form>
  </div>
</template>
<!--
        <q-card flat bordered class="pick-summary">
          <q-card-section class="pick-content">
            <div class="pick-title"><q-icon name="mdi-truck-delivery" /><div><strong>Datos del PICK</strong><span>{{ snapshot.pick.name }}</span></div></div>
            <div class="pick-grid">
              <div v-for="field in compactDocumentFields" :key="field.label" class="pick-field" :class="{'pick-field-wide':field.label==='Cliente'}"><span>{{ field.label }}</span><strong>{{ field.value || '—' }}</strong></div>
            </div>
          </q-card-section>
        </q-card>
      </div>
      <div class="col-12 col-md-5 form-column">
        <q-card flat bordered class="q-mb-sm">
          <q-card-section class="section-title"><q-icon name="mdi-clipboard-text-outline" /> Datos de la incidencia</q-card-section>
          <q-card-section class="row q-col-gutter-sm">
            <q-input :model-value="snapshot?.seller.code || ''" label="Cód. Vendedor" readonly outlined dense stack-label class="col-4" />
            <q-input :model-value="snapshot?.seller.name || ''" label="Vendedor" readonly outlined dense stack-label class="col-8" />
            <q-select v-model="form.type" :options="incident.tipos" option-value="IDTIPO" option-label="DESCTIPO" emit-value map-options label="Tipo de incidencia" outlined dense stack-label class="col-12 col-sm-4" :disable="busy" :rules="[v=>!!v || 'Seleccione un tipo']" hide-bottom-space />
            <q-input :model-value="fmtFecha(form.date)" label="Fecha de registro" outlined dense stack-label class="col-6 col-sm-4" readonly />
            <q-select v-model="form.responsible" :options="users" label="Responsable" outlined dense stack-label class="col-6 col-sm-4" :disable="busy" :rules="[v=>!!v || 'Seleccione responsable']" hide-bottom-space />
          </q-card-section>
          <q-separator />
          <q-card-section class="subsection-title"><q-icon name="mdi-account-outline" /> Contacto de esta incidencia <span>Se ingresa manualmente</span></q-card-section>
          <q-card-section class="row q-col-gutter-sm">
            <q-input v-model="form.contact.name" label="Nombre del contacto" maxlength="150" outlined dense stack-label class="col-12 col-sm-6" :disable="busy" autocomplete="off" />
            <q-input v-model="form.contact.phone" label="Teléfono" mask="### ### ###" unmasked-value outlined dense stack-label class="col-12 col-sm-6" :disable="busy" autocomplete="off" />
            <q-input v-model="form.contact.email" label="Correo" maxlength="80" outlined dense stack-label class="col-12" :disable="busy" autocomplete="off" />
            <q-input v-model="form.contact.address" label="Dirección" maxlength="150" outlined dense stack-label class="col-12" :disable="busy" autocomplete="off" />
          </q-card-section>
        </q-card>
        <q-card flat bordered>
          <q-card-section class="section-title"><q-icon name="mdi-text" /> Motivo de Incidencia</q-card-section>
          <q-card-section><q-input v-model="form.reason" label="Describa el motivo" type="textarea" rows="3" maxlength="800" counter outlined dense stack-label :disable="busy" :rules="[v=>!!v?.trim() || 'Ingrese el motivo']" /></q-card-section>
          <q-separator />
          <q-card-section class="subsection-title evidence-heading"><div><q-icon name="mdi-paperclip" /> Evidencias <q-badge class="count-badge q-ml-xs">{{ evidenceFiles.length }}</q-badge></div><span>Opcional</span></q-card-section>
          <q-card-section class="evidence-content">
            <q-file v-model="evidenceFiles" multiple append accept=".pdf,.mp4,image/jpeg,image/png,image/webp,video/mp4" borderless dense class="evidence-dropzone" :display-value="evidenceFiles.length ? 'Agregar más archivos' : 'Seleccionar archivos'" :disable="busy" :max-files="5" @update:model-value="validateEvidenceSelection" @rejected="onEvidenceRejected">
              <template #prepend><div class="evidence-upload-icon"><q-icon name="mdi-cloud-upload-outline" /></div></template>
              <template #append><q-icon name="mdi-plus-circle-outline" color="secondary" /></template>
              <template #hint>Arrastre archivos aquí o haga clic para buscarlos</template>
            </q-file>
            <div v-if="evidenceFiles.length" class="evidence-list">
              <div v-for="(file,index) in evidenceFiles" :key="`${file.name}-${file.size}-${index}`" class="evidence-file">
                <q-icon :name="evidenceIcon(file)" class="evidence-file-icon" />
                <div class="evidence-file-info"><div>{{ file.name }}</div><span>{{ formatEvidenceSize(file.size) }} · {{ evidenceLabel(file) }}</span></div>
                <q-btn flat round dense size="sm" icon="mdi-close" class="evidence-remove" :aria-label="`Quitar ${file.name}`" @click.stop="removeEvidence(index)" />
              </div>
            </div>
            <div class="evidence-limits"><q-icon name="mdi-information-outline" /> 5 archivos máximo · imágenes/PDF 10 MB · MP4 25 MB</div>
          </q-card-section>
        </q-card>
      </div>
      <div class="col-12 col-md-7 product-column">
        <q-card flat bordered class="product-card q-mb-sm">
          <q-card-section class="section-title products-header">
            <div class="products-heading"><q-icon name="mdi-package-variant-closed" /><span>Productos del PICK</span><q-badge class="count-badge">{{ available.length }}</q-badge></div>
            <div class="products-actions">
            <q-btn label="Todos" aria-label="Seleccionar todos" flat dense no-caps class="secondary-action" :disable="busy || !available.length" @click="selectAll" />
            <q-btn label="Agregar" aria-label="Agregar productos" icon="mdi-plus" unelevated dense no-caps class="primary-action" :disable="busy || !available.some(l=>l.selected)" @click="addSelected" />
            </div>
          </q-card-section>
          <div class="product-scroll">
            <div v-if="!available.length" class="empty-state">{{ snapshot ? 'Todos los productos fueron agregados.' : 'Busque un PICK finalizado para cargar sus productos.' }}</div>
            <q-list separator><q-item v-for="line in available" :key="line.key" tag="label" class="q-py-md">
              <q-item-section side top><q-checkbox v-model="line.selected" color="secondary" :disable="busy" :aria-label="`Seleccionar ${line.code}`" /></q-item-section>
              <q-item-section><q-item-label class="text-weight-bold">{{ line.code }} · {{ line.name }}</q-item-label><q-item-label caption>Categoría: {{ line.category }} · Marca: {{ line.brand }}</q-item-label><div class="q-mt-sm"><OdooSupply :line="line" /></div></q-item-section>
              <q-item-section side top><span>{{ line.quantity }} {{ line.unit }}</span><span class="text-caption">{{ snapshot.currency }} {{ fmtMoney(line.unitPrice) }}</span></q-item-section>
            </q-item></q-list>
          </div>
        </q-card>
        <q-card v-if="selected.length" flat bordered class="product-card">
          <q-card-section class="section-title"><q-icon name="mdi-clipboard-check-outline" /> Productos afectados <q-badge class="count-badge q-ml-sm">{{ selected.length }}</q-badge></q-card-section>
          <div class="affected-scroll" tabindex="0" aria-label="Lista de productos afectados">
            <div v-for="(line,index) in selected" :key="line.key" class="affected-row">
              <span class="affected-index">{{ index+1 }}</span>
              <div class="affected-description">
                <div class="affected-code">{{ line.code }}</div>
                <div class="affected-name">{{ line.name }}<q-tooltip class="text-body2" max-width="400px">{{ line.name }}</q-tooltip></div>
                <div class="affected-meta">{{ line.unit }} · {{ snapshot.currency }} {{ fmtMoney(line.unitPrice) }} / un. con impuestos</div>
                <div class="affected-supply">Stock: {{ line.stock }} · Compra: {{ line.purchased }}
                  <q-btn v-if="line.purchases?.length || line.untraced" flat round dense size="xs" icon="mdi-information-outline" class="secondary-action" :aria-label="`Ver abastecimiento de ${line.code}`">
                    <q-menu max-width="360px"><div class="q-pa-md"><div class="text-weight-bold q-mb-sm">Abastecimiento · {{ line.code }}</div><OdooSupply :line="line" /></div></q-menu>
                  </q-btn>
                </div>
              </div>
              <div class="affected-quantity">
                <div class="quantity-label">Cant. afectada</div>
                <q-input class="quantity-control" input-class="text-center text-weight-bold" v-model.number="line.affected" :aria-label="`Cantidad afectada de ${line.code}`" type="number" min="0.001" :max="line.quantity" step="0.001" outlined dense stack-label hide-bottom-space :disable="busy" :rules="[v=>Number(v)>0 && Number(v)<=line.quantity || `Máx. ${line.quantity}`]" />
                <div class="affected-limit">Máx. {{ line.quantity }}<q-tooltip>{{ line.quantity }} {{ line.unit }} movidos en el PICK</q-tooltip></div>
              </div>
              <q-btn flat round dense size="sm" icon="mdi-trash-can-outline" class="affected-remove" :disable="busy" :aria-label="`Quitar ${line.code}`" @click="line.added=false;line.selected=false"><q-tooltip>Quitar producto</q-tooltip></q-btn>
            </div>
          </div>
          <q-card-section class="amount-summary affected-total"><div><div class="text-weight-medium">Total de la incidencia</div><div class="text-caption text-grey-7">{{ selected.length }} producto{{ selected.length===1 ? '' : 's' }} · Incluye impuestos</div></div><div class="text-h6">{{ snapshot?.currency || '' }} {{ fmtMoney(total) }}</div></q-card-section>
        </q-card>
        <div v-else class="affected-empty-compact"><q-icon name="mdi-cursor-default-click-outline" /><span>Seleccione artículos del PICK y pulse <strong>Agregar</strong>.</span></div>
        <div class="registration-actions row justify-end q-gutter-sm q-mt-md"><q-btn label="Nuevo" icon="mdi-refresh" class="secondary-action" outline no-caps :disable="busy" @click="clear" /><q-btn type="submit" label="Registrar incidencia" aria-label="Registrar incidencia" icon="mdi-check" unelevated no-caps class="primary-action" :loading="saving" :disable="searching || !odoo.status?.ready || !selected.length" /></div>
      </div>
    </q-form>
  </div>
</template>
-->
<script setup>
import { ref,reactive,computed,onMounted,watch } from 'vue'
import { date,useQuasar } from 'quasar'
import { useRouter,useRoute } from 'vue-router'
import { useAuthStore } from 'stores/auth'
import { useIncidentStore } from 'stores/incident'
import { useOdooStore } from 'stores/odoo'
import OdooSupply from 'src/components/OdooSupply.vue'
import { fmtMoney,fmtFecha } from 'src/helpers/format'
const auth=useAuthStore(),incident=useIncidentStore(),odoo=useOdooStore(),router=useRouter(),route=useRoute(),$q=useQuasar()
const stage=computed(()=>route.meta.stage==='PREENTREGA'?'PREENTREGA':'POSTENTREGA')
const isPreDelivery=computed(()=>stage.value==='PREENTREGA')
const pageTitle=computed(()=>isPreDelivery.value?'Registro ATC Preentrega':'Registro ATC Postentrega')
const pageSubtitle=computed(()=>isPreDelivery.value?'Incidencias antes de la entrega al cliente':'Incidencias después de la entrega al cliente')
const searchTitle=computed(()=>isPreDelivery.value?'Buscar PICK pendiente':'Buscar PICK finalizado')
const searchSubtitle=computed(()=>isPreDelivery.value?'PICK en preparación, listo o cancelado antes de la entrega':'Ingrese el almacén y correlativo del movimiento finalizado')
const warehouse=ref('03'),number=ref(''),snapshot=ref(null),token=ref(''),lines=ref([]),error=ref(''),evidenceFiles=ref([])
const searching=ref(false),saving=ref(false),busy=computed(()=>searching.value || saving.value)
const initial=()=>({requestKey:crypto.randomUUID(),date:date.formatDate(Date.now(),'YYYY-MM-DD'),type:null,responsible:auth.usuario,reason:'',contact:{name:'',phone:'',email:'',address:''}})
const form=reactive(initial())
const users=computed(()=>[...new Set([auth.usuario,form.responsible,...incident.usuarios].filter(Boolean))])
const available=computed(()=>lines.value.filter(l=>!l.added))
const selected=computed(()=>lines.value.filter(l=>l.added))
const total=computed(()=>selected.value.reduce((sum,l)=>sum+Math.round(Number(l.affected||0)*l.unitPrice*100)/100,0))
const documentFields=computed(()=>{
  const s=snapshot.value
  if(!s)return []
  if(s.flow==='PREDELIVERY')return [
    {label:'Cliente',value:s.customer.name},{label:'Cód. Cliente',value:s.customer.code},{label:'RUC',value:s.customer.ruc},
    {label:'Venta',value:s.sale.name},{label:'Estado venta',value:s.sale.state},{label:'PICK',value:s.pick.name},
    {label:'Estado PICK',value:s.pick.state},{label:'Entrega',value:s.out.name},{label:'Nro OC',value:s.oc.number},
    {label:'Confirmación venta',value:fmtFecha(s.oc.date)},{label:'Monto total OC',value:`${s.currency} ${fmtMoney(s.oc.total)}`}
  ]
  if(s.flow==='REA')return [
    {label:'Destino',value:s.customer.name},{label:'Almacén destino',value:s.customer.code},{label:'RUC',value:s.customer.ruc},
    {label:'Documento REA',value:s.document?.name||s.sale.name},{label:'PICK',value:s.pick.name},{label:'PACK / INT',value:s.out.name},
    {label:'Fecha programada',value:fmtFecha(s.oc.date)},{label:'Fecha de traslado',value:fmtFecha(s.transfer?.date)},
    {label:'Ubicación destino',value:s.transfer?.destination},{label:'GR',value:s.guide.number||'Sin GR relacionada'},
    {label:'Fecha GR',value:(s.guide.documentDate||s.guide.date)?fmtFecha(s.guide.documentDate||s.guide.date):''},{label:'Factura',value:s.invoice.number||'Sin factura relacionada'},
    {label:'Fecha factura',value:s.invoice.date?fmtFecha(s.invoice.date):''}
  ]
  if(s.flow==='VTA_HISTORY')return [
    {label:'Cliente',value:s.customer.name},{label:'Cód. Cliente',value:s.customer.code},{label:'RUC',value:s.customer.ruc},
    {label:`Venta ${String(s.document?.status||'histórica').toLowerCase()}`,value:s.sale.name},{label:'PICK',value:s.pick.name},{label:'Entrega',value:s.out.name},
    {label:'Guía',value:s.guide.number},{label:'Estado guía',value:s.guide.status},{label:'Fecha entrega',value:s.guide.date},
    {label:'Factura',value:s.invoice.number||'Sin factura'}
  ]
  return [
    {label:'Cliente',value:s.customer.name},{label:'Cód. Cliente',value:s.customer.code},{label:'RUC',value:s.customer.ruc},{label:'Venta',value:s.sale.name},
    {label:'PICK',value:s.pick.name},{label:'Entrega',value:s.out.name},{label:'Nro OC',value:s.oc.number},
    {label:'Nro Guía',value:s.guide.number},{label:'Fecha programación',value:s.guide.date ? fmtFecha(s.guide.date):''},
    {label:'Nro Factura',value:s.invoice.number},{label:'Fecha factura',value:s.invoice.date ? fmtFecha(s.invoice.date):''},
    {label:'Confirmación venta',value:fmtFecha(s.oc.date)},
    {label:'Monto total OC',value:s.oc.total==null ? '' : `${s.currency} ${fmtMoney(s.oc.total)}`}
  ]
})
const compactDocumentFields=computed(()=>documentFields.value.filter(field=>!['PICK'].includes(field.label)))
onMounted(async()=>{try{await Promise.all([odoo.loadStatus(),incident.loadTipos(),incident.loadUsuarios()])}catch(e){error.value=e.message}})
function clear(){snapshot.value=null;token.value='';lines.value=[];evidenceFiles.value=[];error.value='';Object.assign(form,initial())}
watch(stage,()=>clear())
function onEvidenceRejected(){ $q.notify({type:'warning',message:'Solo se admiten hasta 5 imágenes, PDF o videos MP4.'}) }
function evidenceType(file){
  if(file.type)return file.type.toLowerCase()
  const ext=file.name.split('.').pop()?.toLowerCase()
  return ({pdf:'application/pdf',mp4:'video/mp4',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp'})[ext] || ''
}
function evidenceIcon(file){const type=evidenceType(file);return type==='video/mp4'?'mdi-file-video-outline':type==='application/pdf'?'mdi-file-pdf-box':'mdi-file-image-outline'}
function evidenceLabel(file){const type=evidenceType(file);return type==='video/mp4'?'Video MP4':type==='application/pdf'?'Documento PDF':'Imagen'}
function formatEvidenceSize(bytes){return bytes>=1024*1024?`${(bytes/1024/1024).toFixed(1)} MB`:`${Math.max(1,Math.round(bytes/1024))} KB`}
function removeEvidence(index){evidenceFiles.value=evidenceFiles.value.filter((_,i)=>i!==index)}
function validateEvidenceSelection(files){
  const valid=(files || []).filter(file=>file.size>0 && file.size<=(evidenceType(file)==='video/mp4'?25:10)*1024*1024)
  let total=0
  evidenceFiles.value=valid.filter(file=>{total+=file.size;return total<=50*1024*1024})
  if(evidenceFiles.value.length!==(files || []).length)$q.notify({type:'warning',message:'Se omitieron archivos que superan el límite permitido.'})
}
async function search(){
  if(busy.value)return
  searching.value=true;clear()
  try{
    const result=await odoo.search({warehouse:warehouse.value,number:number.value,stage:stage.value})
    snapshot.value=result.snapshot;token.value=result.token
    lines.value=result.snapshot.lines.map(l=>({...l,selected:false,added:false,affected:l.quantity}))
    // Each incident has its own contact, entered manually even when reusing a PICK.
    const responsible=await incident.buscarResponsable(result.snapshot.customer.code)
    if(responsible)form.responsible=responsible.trim()
  }catch(e){error.value=e.message}finally{searching.value=false}
}
function selectAll(){const checked=!available.value.every(l=>l.selected);available.value.forEach(l=>{l.selected=checked})}
function addSelected(){available.value.filter(l=>l.selected).forEach(l=>{l.added=true;l.selected=false})}
async function save(){
  if(busy.value || !snapshot.value || !selected.value.length)return
  saving.value=true;error.value=''
  try{
    form.date=date.formatDate(Date.now(),'YYYY-MM-DD')
    const evidence=await Promise.all(evidenceFiles.value.map(async file=>({name:file.name,type:evidenceType(file),data:new Uint8Array(await file.arrayBuffer())})))
    const payload={...JSON.parse(JSON.stringify(form)),evidence,lines:selected.value.map(l=>({key:l.key,quantity:Number(l.affected)}))}
    const result=await odoo.save(token.value,payload)
    $q.notify({type:'positive',message:`Incidencia #${result.id} registrada con origen ODOO`})
    clear();await router.push(`/inc-corp/detalle/${result.id}`)
  }catch(e){error.value=e.message;$q.notify({type:'negative',message:e.message})}finally{saving.value=false}
}
</script>
<style scoped>
.atc-page { max-width:1400px; margin:auto; min-height:calc(100vh - 120px); color:#26322c; }
.historical-warning { color:#82452f; background:#fff2ec; border:1px solid #f1cabb; }
.page-heading h1 { font-size:22px; line-height:1.2; font-weight:700; margin:0 0 3px; letter-spacing:-.4px; }
.page-heading p { color:#69756e; font-size:13px; margin:0; }
.page-heading .text-overline { font-size:9px; letter-spacing:1.4px; line-height:1.7; }
.atc-page :deep(.q-card) { border:1px solid #e1e6e0; border-radius:12px; overflow:hidden; box-shadow:0 2px 5px #24332904; }
.section-title { background:#f5f7f2; color:#344332; padding:12px 16px; font-weight:600; font-size:13px; border-bottom:1px solid #e5e9e2; }
.section-title > .q-icon { margin-right:6px; font-size:18px; color:#728454; }
.subsection-title { display:flex; align-items:center; gap:7px; padding:10px 14px 4px; color:#526146; font-size:12px; font-weight:600; }
.subsection-title > .q-icon { font-size:17px; color:#728454; }
.subsection-title > span { margin-left:auto; color:#8a9384; font-size:10px; font-weight:400; }
.step-number { display:inline-flex; justify-content:center; align-items:center; width:23px; height:23px; border-radius:7px; background:#e5ecd7; color:#516c31; font-size:12px; margin-right:8px; }
.primary-action { background:#526e36 !important; color:white !important; border-radius:7px; }
.secondary-action { color:#526e36; border-radius:7px; }
.count-badge { background:#e6ebe2; color:#536449; font-weight:600; }
.search-card { display:inline-block; width:auto; max-width:100%; }
.search-fields { display:grid; grid-template-columns:90px 110px 120px 170px; align-items:center; gap:10px; padding:10px 12px; }
.search-fields .q-btn { height:40px; }
.pick-content { display:grid; grid-template-columns:150px minmax(0,1fr); align-items:center; gap:14px; padding:11px 14px; }
.pick-title { display:flex; align-items:center; gap:8px; min-width:0; }
.pick-title > .q-icon { color:#728454; font-size:20px; }
.pick-title strong, .pick-title span { display:block; }
.pick-title strong { font-size:12px; }
.pick-title span { color:#7f8978; font-size:9px; margin-top:2px; }
.pick-title .q-badge { margin-left:auto; }
.pick-grid { display:grid; grid-template-columns:repeat(7,minmax(0,1fr)); gap:9px 16px; padding-left:14px; border-left:1px solid #e5e9e2; }
.pick-field { min-width:0; }
.pick-field-wide { grid-column:span 2; }
.pick-field span { display:block; color:#818a7c; font-size:10px; margin-bottom:2px; }
.pick-field strong { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:#2e392f; font-size:12px; font-weight:600; }
.form-column > .q-card { margin-bottom:14px; }
.product-column { align-self:flex-start; position:sticky; top:16px; }
.product-card { margin-bottom:14px; }
.products-header { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px; }
.products-heading { display:flex; align-items:center; gap:6px; }
.products-heading > .q-icon { color:#728454; font-size:18px; margin-right:2px; }
.products-actions { display:flex; align-items:center; gap:8px; margin-left:auto; flex-shrink:0; }
.products-actions .q-btn { height:34px; min-height:34px; padding:0 12px; }
.products-actions :deep(.q-btn__content) { flex-wrap:nowrap; gap:6px; line-height:1; }
.products-actions :deep(.q-icon) { font-size:20px; margin:0; }
.evidence-heading { display:flex; align-items:center; justify-content:space-between; }
.evidence-heading > span { color:#7d8777; font-size:11px; font-weight:400; }
.evidence-content { padding:12px; }
.evidence-dropzone { min-height:64px; padding:7px 12px; border:1px dashed #aebba1; border-radius:9px; background:#fafcf7; transition:.2s ease; }
.evidence-dropzone:hover { border-color:#526e36; background:#f5f8ef; }
.evidence-dropzone :deep(.q-field__control), .evidence-dropzone :deep(.q-field__marginal) { min-height:48px; height:48px; }
.evidence-dropzone :deep(.q-field__native) { color:#405431; font-weight:600; }
.evidence-upload-icon { display:flex; align-items:center; justify-content:center; width:36px; height:36px; border-radius:9px; background:#eaf0df; color:#526e36; }
.evidence-upload-icon .q-icon { font-size:22px; }
.evidence-list { max-height:150px; overflow-y:auto; margin-top:10px; border:1px solid #edf0e9; border-radius:8px; }
.evidence-file { display:grid; grid-template-columns:30px minmax(0,1fr) 28px; align-items:center; gap:8px; min-height:48px; padding:7px 9px; border-bottom:1px solid #edf0e9; }
.evidence-file:last-child { border-bottom:0; }
.evidence-file-icon { font-size:21px; color:#667d4c; }
.evidence-file-info { min-width:0; font-size:12px; font-weight:600; }
.evidence-file-info > div { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.evidence-file-info span { display:block; margin-top:2px; color:#879080; font-size:10px; font-weight:400; }
.evidence-remove { color:#8a9384; }
.evidence-remove:hover { color:#b84040; background:#fff2f0; }
.evidence-limits { display:flex; align-items:center; gap:5px; margin-top:8px; color:#7d8777; font-size:10px; }
.product-scroll { overflow:auto; max-height:360px; }
.product-scroll > .empty-state { padding:18px; margin:10px; }
.product-scroll :deep(.q-item) { min-height:0; padding-top:10px; padding-bottom:10px; }
.empty-state { padding:40px 24px; margin:14px; border:1px dashed #dfe5d9; border-radius:8px; text-align:center; color:#7b8578; font-size:13px; background:#fafbf8; }
.affected-scroll { max-height:300px; overflow-y:auto; overscroll-behavior:contain; scrollbar-gutter:stable; }
.affected-empty-compact { display:flex; align-items:center; justify-content:center; gap:8px; min-height:54px; padding:10px 14px; border:1px dashed #ccd5c3; border-radius:10px; color:#74806d; background:#fafbf8; font-size:12px; }
.affected-empty-compact .q-icon { color:#647b4b; font-size:19px; }
.affected-row { display:grid; grid-template-columns:20px minmax(0,1fr) 98px 28px; gap:10px; align-items:start; padding:14px 12px; border-bottom:1px solid #edf0e9; }
.affected-row:last-child { border-bottom:0; }
.affected-index { color:#8b9586; font-size:11px; padding-top:3px; }
.affected-code { color:#718064; font-size:11px; font-weight:600; letter-spacing:.3px; }
.affected-name { font-size:12px; font-weight:600; line-height:1.4; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; margin:3px 0; }
.affected-meta, .affected-supply, .affected-limit { font-size:11px; color:#7b8476; line-height:1.6; }
.affected-supply { display:flex; align-items:center; gap:4px; min-height:22px; }
.affected-quantity { padding-top:0; }
.quantity-label { font-size:10px; font-weight:600; color:#6d7964; text-align:center; margin-bottom:5px; }
.quantity-control :deep(.q-field__control), .quantity-control :deep(.q-field__marginal) { height:32px; min-height:32px; }
.quantity-control :deep(.q-field__control) { background:#f7f9f4; }
.quantity-control :deep(.q-field__native) { padding:0; font-size:14px; color:#40592a; }
.quantity-control :deep(input[type=number]) { appearance:textfield; -moz-appearance:textfield; }
.quantity-control :deep(input::-webkit-inner-spin-button), .quantity-control :deep(input::-webkit-outer-spin-button) { -webkit-appearance:none; margin:0; }
.affected-limit { text-align:center; margin-top:4px; font-size:10px; }
.affected-remove { margin-top:20px; color:#8a9384; border-radius:6px; }
.affected-remove:hover { color:#b84040; background:#fff2f0; }
.affected-total { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:12px 16px; }
.affected-total .text-h6 { white-space:nowrap; font-size:21px !important; }
@media(max-width:480px) { .affected-row { grid-template-columns:minmax(0,1fr) 86px 24px; gap:6px; } .affected-index { display:none; } .affected-total { flex-wrap:wrap; } }
.amount-summary { background:#f2f5ec; border-top:1px solid #e1e7d8; }
.amount-summary .text-h6 { font-size:24px; font-weight:700; color:#40592a; font-variant-numeric:tabular-nums; }
.atc-page :deep(.q-field__control) { border-radius:7px; }
.atc-page :deep(.q-field__native) { font-size:13px; }
.atc-page :deep(.q-item__label) { font-size:13px; line-height:1.5 !important; }
.atc-page :deep(.q-field--readonly .q-field__control:before) { border-style:solid; border-color:#e5e9e2; background:#f7f9f5; }
.atc-page :deep(.q-field--readonly .q-field__native), .atc-page :deep(.q-field--readonly .q-field__label) { z-index:1; }
@media(max-width:1023px) { .product-column { position:static; } .atc-page { padding:16px; } .pick-content { grid-template-columns:1fr; } .pick-grid { grid-template-columns:repeat(3,minmax(0,1fr)); padding:10px 0 0; border-left:0; border-top:1px solid #e5e9e2; } }
@media(max-width:700px) { .search-card { display:block; width:100%; } .search-fields { grid-template-columns:90px minmax(90px,1fr) minmax(100px,1fr); } .search-fields .q-btn { grid-column:1/-1; } .pick-grid { grid-template-columns:repeat(2,minmax(0,1fr)); } .pick-field-wide { grid-column:span 2; } }

/* Apariencia original del primer Registro ATC ODOO. */
.atc-page :deep(.q-card) { border-radius:4px; box-shadow:none; }
.section-title { background:var(--q-primary); color:#fff; padding:8px 16px; font-weight:700; font-size:14px; border-bottom:0; }
.section-title > .q-icon { color:#fff; font-size:20px; margin-right:6px; }
.search-card { display:block; width:auto; max-width:none; margin-bottom:8px; }
.search-fields { display:grid; grid-template-columns:90px 110px 120px minmax(150px,1fr); gap:8px; padding:12px 16px; }
.search-fields .q-btn { height:40px; }
.form-column > .q-card { margin-bottom:10px; }
.product-column { display:block; position:sticky; top:12px; align-self:flex-start; }
.product-card { display:block; min-height:0; }
.product-scroll { overflow:auto; max-height:260px; }
.selected-scroll { max-height:310px; }
.product-empty { padding:22px; text-align:center; color:#7d8778; font-size:13px; }
.available-product { min-height:76px; padding:10px 14px; }
.product-code { color:#667b50; font-size:11px; font-weight:700; letter-spacing:.2px; }
.product-name { color:#283329; font-size:13px; font-weight:600; line-height:1.35; margin:2px 0; }
.product-values { min-width:108px; align-items:flex-end; color:#526146; }
.product-values strong { font-size:13px; }
.product-values span { color:#7d8778; font-size:11px; margin-top:2px; }
.selected-product { display:grid; grid-template-columns:24px minmax(0,1fr) 116px 32px; align-items:center; gap:10px; padding:12px 14px; border-bottom:1px solid #e8ece5; }
.selected-product:last-child { border-bottom:0; }
.selected-index { display:flex; align-items:center; justify-content:center; width:22px; height:22px; border-radius:6px; background:#edf1e7; color:#5f7548; font-size:11px; font-weight:700; }
.selected-info { min-width:0; }
.selected-info .product-name { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.product-caption { color:#7d8778; font-size:11px; }
.selected-quantity > span { display:block; margin-bottom:4px; color:#697663; font-size:10px; font-weight:600; text-align:center; }
.selected-quantity small { display:block; margin-top:3px; color:#8a9385; font-size:10px; text-align:center; }
.selected-quantity :deep(.q-field__control), .selected-quantity :deep(.q-field__marginal) { height:34px; min-height:34px; }
.remove-product { color:#87917f; }
.remove-product:hover { color:#bd3c3c; background:#fff2f2; }
.product-total { display:flex; align-items:center; justify-content:space-between; gap:16px; padding:12px 16px; background:#f2f5ec; border-top:1px solid #dfe6d8; }
.product-total strong, .product-total span { display:block; }
.product-total span { color:#75806f; font-size:11px; margin-top:2px; }
.product-total > div:last-child { color:#405d28; font-size:22px; font-weight:700; white-space:nowrap; }
.subsection-title { padding:10px 16px 4px; }
@media(max-width:1023px) { .product-column { position:static; } }
@media(max-width:700px) { .search-fields { grid-template-columns:repeat(3,minmax(0,1fr)); } .search-fields .q-btn { grid-column:1/-1; } .selected-product { grid-template-columns:22px minmax(0,1fr) 96px 28px; gap:7px; padding:10px 8px; } .product-total { flex-wrap:wrap; } }

/* Distribución del registro alineada con la vista de detalle. */
.register-heading { margin-bottom:10px; }
.lookup-bar { display:flex; align-items:center; justify-content:space-between; gap:24px; margin-bottom:14px; padding:10px 12px 10px 16px; border:1px solid #e1e6df; border-radius:10px; background:#f7f9f4; }
.lookup-heading { display:flex; align-items:center; gap:10px; min-width:220px; }
.lookup-heading > .q-icon { color:#6f8259; font-size:22px; }
.lookup-heading strong, .lookup-heading span { display:block; }
.lookup-heading strong { color:#344332; font-size:13px; }
.lookup-heading span { color:#7d8777; font-size:10px; margin-top:2px; }
.registration-layout { display:grid; grid-template-columns:minmax(0,5fr) minmax(0,7fr); gap:14px 16px; align-items:start; }
.form-column { display:contents; }
.form-column > .q-card { margin:0; }
.search-card { grid-column:1/-1; justify-self:start; margin:0; }
.pick-summary-card { grid-column:1/-1; margin:0; }
.incident-form-card { grid-column:1; }
.contact-form-card { grid-column:2; border-left:3px solid #809565 !important; background:#fafbf8; }
.contact-form-card > .section-title { background:#f0f4eb; }
.reason-evidence-card { grid-column:1/-1; display:grid; grid-template-columns:minmax(0,3fr) minmax(360px,2fr); align-self:start; }
.reason-evidence-card > .reason-title { grid-column:1; grid-row:1; }
.reason-evidence-card > .reason-content { grid-column:1; grid-row:2; padding:12px 14px; }
.reason-evidence-card > .q-separator { display:none; }
.reason-evidence-card > .evidence-heading { grid-column:2; grid-row:1; border-left:1px solid #e4e9df; border-bottom:1px solid #e4e9df; padding:10px 14px; background:#f5f7f2; }
.reason-evidence-card > .evidence-content { grid-column:2; grid-row:2; border-left:1px solid #e4e9df; padding:10px 12px; }
.product-column { grid-column:1/-1; display:grid; grid-template-columns:minmax(0,5fr) minmax(0,7fr); gap:14px 16px; align-items:start; margin:0; position:static; }
.product-column > .product-card { margin:0; }
.product-column > .registration-actions, .product-column > .row.justify-end { grid-column:1/-1; }
.registration-actions { display:flex; justify-content:flex-end; align-items:center; gap:10px; padding-top:2px; }
.registration-actions .q-btn { min-height:40px; border-radius:8px; padding:0 16px; font-size:13px; font-weight:600; }
.new-record-btn { color:#607052; border-color:#aebaa4; background:#fff; }
.new-record-btn:hover { background:#f5f7f2; }
.submit-incident-btn { min-width:190px; box-shadow:0 3px 8px rgba(69,94,46,.18); }
.registration-actions :deep(.q-icon) { font-size:20px; }
.section-title { min-height:44px; display:flex; align-items:center; padding:10px 14px; background:#f5f7f2; color:#3d4d34; border-bottom:1px solid #e4e9df; font-size:13px; font-weight:600; }
.section-title > .q-icon { color:#768664; font-size:18px; }
.pick-fields { display:grid; grid-template-columns:repeat(7,minmax(0,1fr)); gap:10px 16px; padding:12px 16px; }
.pick-fields .wide-field { grid-column:span 2; }
.pick-fields span { display:block; color:#7e887a; font-size:10px; margin-bottom:2px; }
.pick-fields strong { display:block; overflow:hidden; color:#2e392f; font-size:12px; font-weight:600; text-overflow:ellipsis; white-space:nowrap; }
.pick-name { color:#536947; font-size:12px; letter-spacing:.2px; }
.pick-search-toolbar { justify-content:space-between; gap:18px; padding:9px 12px 9px 16px; }
.pick-search-title { display:flex; align-items:center; gap:7px; flex-shrink:0; }
.pick-search-title > .q-icon { color:#768664; font-size:19px; }
.pick-search-fields { display:grid; grid-template-columns:82px 100px 115px 130px; align-items:center; gap:8px; margin-left:auto; }
.pick-search-fields :deep(.q-field__control), .pick-search-fields :deep(.q-field__marginal) { height:36px; min-height:36px; background:#fff; }
.pick-search-fields .q-btn { height:36px; }
.products-toolbar { justify-content:space-between; gap:12px; }
.products-toolbar > div { display:flex; align-items:center; gap:7px; }
.products-toolbar > div:last-child { margin-left:auto; }
.products-toolbar .q-btn { min-height:32px; }
.product-actions-compact { padding:3px; border:1px solid #dfe6d8; border-radius:9px; background:#fff; }
.product-actions-compact .select-all-btn { height:30px; min-height:30px; padding:0 9px; color:#5f7449; border-radius:7px; font-size:11px; }
.product-actions-compact .select-all-btn :deep(.q-icon) { font-size:17px; }
.product-actions-compact .add-products-btn { min-height:30px; padding:0 12px 0 9px; border-radius:7px; font-size:12px; }
.product-actions-compact .add-products-btn :deep(.q-icon) { font-size:18px; }
.incident-form-card > .q-card__section:last-child, .contact-form-card > .q-card__section:last-child { padding:12px 14px; }
.reason-evidence-card { align-self:start; }
@media(max-width:1023px) { .registration-layout { grid-template-columns:1fr; } .search-card,.pick-summary-card,.incident-form-card,.contact-form-card,.reason-evidence-card,.product-column { grid-column:1; } .pick-fields { grid-template-columns:repeat(3,minmax(0,1fr)); } .reason-evidence-card { grid-template-columns:1fr 1fr; } }
@media(max-width:760px) { .lookup-bar { display:block; } .lookup-heading { margin-bottom:10px; } .pick-search-fields { grid-template-columns:repeat(3,minmax(0,1fr)); margin:0; } .pick-search-fields .q-btn { grid-column:1/-1; } .reason-evidence-card,.product-column { grid-template-columns:1fr; } .reason-evidence-card > .reason-title,.reason-evidence-card > .reason-content,.reason-evidence-card > .evidence-heading,.reason-evidence-card > .evidence-content { grid-column:1; grid-row:auto; border-left:0; } .reason-evidence-card > .evidence-heading { border-top:1px solid #e4e9df; } }
@media(max-width:599px) { .pick-fields { grid-template-columns:repeat(2,minmax(0,1fr)); } .pick-fields .wide-field { grid-column:span 2; } .registration-actions { display:grid; grid-template-columns:1fr 1.35fr; } .registration-actions .q-btn,.submit-incident-btn { width:100%; min-width:0; padding:0 8px; } }

/* Superficies limpias: el color queda reservado para acciones y acentos. */
.atc-page :deep(.q-card),
.section-title,
.contact-form-card,
.contact-form-card > .section-title,
.reason-evidence-card > .evidence-heading,
.lookup-bar,
.empty-state,
.affected-empty-compact,
.evidence-dropzone,
.amount-summary,
.product-total {
  background:#fff;
}
.atc-page :deep(.q-field--readonly .q-field__control:before),
.quantity-control :deep(.q-field__control) {
  background:#fff;
}

/* Mayor jerarquía visual sin perder las superficies blancas. */
.atc-page :deep(.q-card) {
  border:1px solid #dbe3d5;
  border-radius:12px;
  box-shadow:0 5px 16px rgba(57,75,43,.07);
}
.page-heading .text-overline {
  display:inline-flex;
  align-items:center;
  min-height:22px;
  margin-bottom:3px;
  padding:2px 9px;
  border-radius:20px;
  color:#536d36;
  background:#eaf0dc;
  font-weight:700;
}
.section-title {
  min-height:54px;
  padding:9px 14px;
  border-bottom:1px solid #dfe6d9;
  border-left:4px solid #688548;
  background:#fff;
  color:#2f4028;
  font-size:13px;
  font-weight:700;
}
.section-title > .q-icon,
.section-title > div:first-child > .q-icon,
.evidence-heading > div:first-child > .q-icon,
.pick-search-title > .q-icon {
  display:inline-grid;
  place-items:center;
  flex:0 0 32px;
  width:32px;
  height:32px;
  margin-right:9px;
  border-radius:9px;
  color:#536f34;
  background:#eaf0dc;
  font-size:18px;
}
.contact-form-card { border-left:1px solid #dbe3d5 !important; }
.reason-evidence-card > .evidence-heading {
  min-height:54px;
  padding:9px 14px;
  border-left:4px solid #688548;
  background:#fff;
  color:#2f4028;
  font-weight:700;
}
.reason-evidence-card > .evidence-heading > div:first-child { display:flex; align-items:center; }
.products-toolbar > div:first-child { display:flex; align-items:center; }
.lookup-bar {
  min-height:72px;
  padding:12px 14px 12px 18px;
  border:1px solid #d7e1ce;
  border-left:5px solid #688548;
  border-radius:12px;
  box-shadow:0 4px 14px rgba(57,75,43,.07);
}
.lookup-heading > .q-icon {
  display:grid;
  place-items:center;
  width:38px;
  height:38px;
  border-radius:10px;
  color:#fff;
  background:#688548;
  font-size:21px;
}
.step-number {
  box-shadow:inset 0 0 0 1px #d4dfc5;
  font-weight:700;
}
.count-badge {
  min-width:22px;
  padding:4px 7px;
  justify-content:center;
  border-radius:10px;
  color:#48602f;
  background:#e4ecd8;
}
.product-actions-compact {
  border-color:#d4dfca;
  box-shadow:0 2px 7px rgba(57,75,43,.06);
}
.available-product:hover,
.selected-product:hover,
.affected-row:hover {
  background:#fbfcf8;
}
.evidence-dropzone {
  border-width:2px;
  border-color:#c4d2b5;
}
.incident-form-card > .q-card__section:last-child,
.contact-form-card > .q-card__section:last-child,
.reason-evidence-card > .reason-content,
.reason-evidence-card > .evidence-content,
.pick-fields {
  padding:14px 16px;
}
.registration-actions {
  padding:8px 0 2px;
}
.submit-incident-btn {
  min-height:42px;
  box-shadow:0 4px 12px rgba(69,94,46,.24);
}
.reversed-badge {
  margin-left:6px;
  padding:3px 7px;
  border-radius:8px;
  color:#98462f;
  background:#ffebe4;
  font-size:10px;
  font-weight:700;
  vertical-align:middle;
}
</style>

