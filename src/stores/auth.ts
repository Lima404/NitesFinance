import type { Session } from '@supabase/supabase-js'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

import { loginErrorMessage, readAuthErrorFromUrl } from '@/lib/auth-errors'
import { supabase } from '@/lib/supabase'

export const useAuthStore = defineStore('auth', () => {
  const session = ref<Session | null>(null)
  const user = computed(() => session.value?.user ?? null)
  /** Erro do último retorno do Google (ex: e-mail sem convite), pra mostrar no login. */
  const loginError = ref('')

  const displayName = computed(() => {
    const meta = user.value?.user_metadata
    return (
      (meta?.full_name as string | undefined) ??
      (meta?.name as string | undefined) ??
      user.value?.email ??
      ''
    )
  })
  const avatarUrl = computed(() => user.value?.user_metadata?.avatar_url as string | undefined)

  let initPromise: Promise<void> | null = null

  /** Carrega a sessão salva (e conclui o retorno do login do Google) uma única vez. */
  function init(): Promise<void> {
    initPromise ??= (async () => {
      const { data } = await supabase.auth.getSession()
      session.value = data.session
      supabase.auth.onAuthStateChange((_event, newSession) => {
        session.value = newSession
      })

      // Se o login voltou com erro, guarda a mensagem e limpa a URL.
      const { search, hash, pathname } = window.location
      const urlError = readAuthErrorFromUrl(search, hash)
      if (urlError !== null) {
        loginError.value = loginErrorMessage(urlError)
        window.history.replaceState(window.history.state, '', pathname)
      }
    })()
    return initPromise
  }

  async function signInWithGoogle(redirectPath = '/') {
    loginError.value = ''
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: new URL(redirectPath, window.location.origin).toString() },
    })
    if (error) throw error
  }

  async function signOut() {
    const { error } = await supabase.auth.signOut()
    if (error) throw error
  }

  return { session, user, loginError, displayName, avatarUrl, init, signInWithGoogle, signOut }
})
