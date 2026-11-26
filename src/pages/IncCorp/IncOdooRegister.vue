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
<style scoped src="../../css/atc-register.css"></style>

