<template>
  <div class="speed-register">
    <q-btn-toggle
      v-model="tipo"
      class="speed-switch"
      no-caps
      unelevated
      toggle-color="secondary"
      color="white"
      text-color="grey-8"
      :options="[
        { label: 'ATC', value: 'atc', icon: 'mdi-account-tie-outline' },
        { label: 'LGST', value: 'lgst', icon: 'mdi-truck-outline' }
      ]"
    />
    <IncCorpRegister v-if="tipo === 'atc'" />
    <IncLogRegister v-else />
  </div>
</template>

<script setup>
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import IncCorpRegister from 'pages/IncCorp/IncCorpRegister.vue'
import IncLogRegister from 'pages/IncLog/IncLogRegister.vue'

// Un solo módulo de registro Speed: el selector cambia entre ATC (pedido) y LGST (vale).
const STORAGE_KEY = 'speed-register-tipo'
const route = useRoute()
const router = useRouter()

function initialTipo() {
  if (route.query.tipo === 'atc' || route.query.tipo === 'lgst') return route.query.tipo
  try { return localStorage.getItem(STORAGE_KEY) === 'lgst' ? 'lgst' : 'atc' } catch { return 'atc' }
}

const tipo = ref(initialTipo())

watch(tipo, value => {
  try { localStorage.setItem(STORAGE_KEY, value) } catch { /* sin almacenamiento */ }
  router.replace({ query: { ...route.query, tipo: value } })
})
</script>

<style scoped>
.speed-register {
  position: relative;
  max-width: 1400px;
  margin: 0 auto;
}
.speed-switch {
  position: absolute;
  top: 22px;
  right: 24px;
  z-index: 5;
  border: 1px solid #dbe3d5;
  border-radius: 8px;
  overflow: hidden;
}
.speed-switch :deep(.q-btn) {
  min-height: 34px;
  padding: 0 14px;
  font-weight: 600;
}
</style>
