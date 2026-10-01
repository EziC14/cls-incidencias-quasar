<template>
  <div class="text-caption text-grey-8">
    <div>Stock: {{ line.stock }} · Compra: {{ line.purchased }}</div>
    <div v-for="p in line.purchases" :key="p.number">{{ p.number }}: {{ p.quantity == null ? 'cantidad no trazable' : p.quantity }} · {{ p.receipts.join(', ') }}</div>
    <div v-if="line.untraced" class="text-orange-9">{{ line.untraced }} unidades sin reparto exacto por compra. Las recepciones compartidas no identifican una cantidad por destino.</div>
  </div>
</template>
<script setup>defineProps({line:{type:Object,required:true}})</script>
