import { createRouter, createWebHashHistory } from 'vue-router'
import { useAuthStore } from 'stores/auth'

const routes = [
  {
    path: '/login',
    component: () => import('layouts/LoginLayout.vue'),
    children: [
      { path: '', component: () => import('pages/LoginPage.vue') }
    ]
  },
  {
    path: '/',
    component: () => import('layouts/MainLayout.vue'),
    meta: { requiresAuth: true },
    children: [
      { path: '', redirect: '/inc-corp/listar' },
      { path: 'speed/registrar', name: 'SpeedRegister', component: () => import('pages/SpeedRegister.vue') },
      { path: 'inc-corp/registrar', name: 'IncCorpRegister', redirect: { path: '/speed/registrar', query: { tipo: 'atc' } } },
      { path: 'inc-odoo/registrar', name: 'IncOdooRegister', component: () => import('pages/IncCorp/IncOdooRegister.vue'), meta:{stage:'POSTENTREGA'} },
      { path: 'inc-odoo/preentrega', name: 'IncOdooPreDelivery', component: () => import('pages/IncCorp/IncOdooRegister.vue'), meta:{stage:'PREENTREGA'} },
      { path: 'inc-corp/listar', name: 'IncCorpList', component: () => import('pages/IncCorp/IncCorpList.vue') },
      { path: 'inc-corp/detalle/:id', name: 'IncCorpDetail', component: () => import('pages/IncCorp/IncCorpDetail.vue') },
      { path: 'inc-corp/resuelto/:id', name: 'IncResuelto', component: () => import('pages/IncCorp/IncResuelto.vue') },
      { path: 'inc-log/registrar', name: 'IncLogRegister', redirect: { path: '/speed/registrar', query: { tipo: 'lgst' } } },
      { path: 'config', redirect: '/config/asignaciones' },
      { path: 'config/asignaciones', name: 'ConfigAsignaciones', component: () => import('pages/ConfigPage.vue') },
      { path: 'config/permisos', name: 'ConfigPermisos', component: () => import('pages/ConfigPage.vue') },
      { path: 'config/tipos', name: 'ConfigTipos', component: () => import('pages/ConfigPage.vue') },
      { path: 'config/general', name: 'ConfigGeneral', component: () => import('pages/ConfigPage.vue') },
      { path: 'config/usuarios', name: 'ConfigUsuarios', component: () => import('pages/ConfigPage.vue') },
      { path: 'config/notificaciones', name: 'ConfigNotificaciones', component: () => import('pages/ConfigPage.vue') }
    ]
  }
]

const router = createRouter({
  history: createWebHashHistory(),
  routes
})

router.beforeEach((to, from, next) => {
  const stored = localStorage.getItem('auth')
  if (stored) {
    const { usuario, clave, isAdmin } = JSON.parse(stored)
    const auth = useAuthStore()
    if (!auth.usuario) {
      auth.usuario = String(usuario || '').toUpperCase()
      auth.clave = String(clave || '').toUpperCase()
      auth.loggedIn = true
      auth.isAdmin = !!isAdmin
    }
  }
  if (to.meta.requiresAuth && !stored) {
    next('/login')
  } else {
    const auth = useAuthStore()
    if (to.path.startsWith('/config') && stored && !auth.isAdmin) {
      next('/inc-corp/listar')
    } else {
      next()
    }
  }
})

export default router
