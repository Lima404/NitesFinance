import { createRouter, createWebHistory } from 'vue-router'

import AppLayout from '@/layouts/AppLayout.vue'
import { useAuthStore } from '@/stores/auth'
import { useHouseholdStore } from '@/stores/household'

declare module 'vue-router' {
  interface RouteMeta {
    /** Rota acessível sem login. */
    public?: boolean
    /** Tela de quem entrou mas ainda não está numa casa. */
    onboarding?: boolean
    /** Título da página (aba do navegador e cabeçalho). */
    title?: string
  }
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/LoginView.vue'),
      meta: { public: true, title: 'Entrar' },
    },
    {
      path: '/boas-vindas',
      name: 'boas-vindas',
      component: () => import('@/views/BoasVindasView.vue'),
      meta: { onboarding: true, title: 'Boas-vindas' },
    },
    {
      path: '/',
      component: AppLayout,
      children: [
        {
          path: '',
          name: 'dashboard',
          component: () => import('@/views/DashboardView.vue'),
          meta: { title: 'Visão geral' },
        },
        {
          path: 'orcamento',
          name: 'orcamento',
          component: () => import('@/views/OrcamentoView.vue'),
          meta: { title: 'Orçamento' },
        },
        {
          path: 'movimentacoes',
          name: 'movimentacoes',
          component: () => import('@/views/MovimentacoesView.vue'),
          meta: { title: 'Movimentações' },
        },
        {
          path: 'importar',
          name: 'importar',
          component: () => import('@/views/ImportarView.vue'),
          meta: { title: 'Importar extrato' },
        },
        {
          path: 'recorrentes',
          name: 'recorrentes',
          component: () => import('@/views/RecorrentesView.vue'),
          meta: { title: 'Despesas recorrentes' },
        },
        {
          path: 'feira',
          name: 'feira',
          component: () => import('@/views/FeiraView.vue'),
          meta: { title: 'Feira' },
        },
        {
          path: 'casa',
          name: 'casa',
          component: () => import('@/views/CasaView.vue'),
          meta: { title: 'Casa' },
        },
        {
          path: 'categorias',
          name: 'categorias',
          component: () => import('@/views/CategoriasView.vue'),
          meta: { title: 'Categorias' },
        },
        {
          path: 'configuracoes',
          name: 'configuracoes',
          component: () => import('@/views/ConfiguracoesView.vue'),
          meta: { title: 'Configurações' },
        },
      ],
    },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

router.beforeEach(async (to) => {
  const auth = useAuthStore()
  await auth.init()

  if (to.meta.public) {
    return auth.user ? { name: 'dashboard' } : true
  }
  if (!auth.user) {
    // Se o login voltou com erro, a query da URL é o erro: não vale a pena guardar.
    const redirect = auth.loginError ? to.path : to.fullPath
    return { name: 'login', query: redirect === '/' ? {} : { redirect } }
  }

  // Logado, mas fora de uma casa: cria a casa (ou mostra o erro pra tentar de novo).
  // Quem foi convidado entra na casa automaticamente dentro do load().
  const household = useHouseholdStore()
  await household.load()
  if (to.meta.onboarding) {
    return household.current ? { name: 'dashboard' } : true
  }
  if (!household.current) return { name: 'boas-vindas' }
  return true
})

router.afterEach((to) => {
  document.title = to.meta.title ? `${to.meta.title} · NitesFinance` : 'NitesFinance'
})

export default router
