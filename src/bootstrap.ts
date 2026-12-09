import { createPinia } from 'pinia'
import { createApp } from 'vue'

import App from './App.vue'
import router from './router'

// ApexCharts não é registrado aqui de propósito: ele pesa ~1 MB. Cada tela com gráfico
// importa o componente sob demanda, ex.:
//   const ApexChart = defineAsyncComponent(() => import('vue3-apexcharts'))
export function mountApp() {
  const app = createApp(App)
  app.use(createPinia())
  app.use(router)
  app.mount('#app')
}
