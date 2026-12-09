import './assets/main.css'

import { isSupabaseConfigured } from './lib/env'

// Sem o .env do Supabase o app não tem como funcionar: mostra o passo a passo em vez de uma tela em branco.
if (isSupabaseConfigured) {
  void import('./bootstrap').then(({ mountApp }) => mountApp())
} else {
  void Promise.all([import('vue'), import('./views/SetupNeededView.vue')]).then(
    ([{ createApp }, { default: SetupNeededView }]) => createApp(SetupNeededView).mount('#app'),
  )
}
