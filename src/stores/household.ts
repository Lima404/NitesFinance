import { defineStore } from 'pinia'
import { ref } from 'vue'

import { supabase } from '@/lib/supabase'

import { useAuthStore } from './auth'

export interface Household {
  id: string
  name: string
  role: 'owner' | 'member'
}

/** A casa de quem está logado. Cada pessoa participa de uma casa só. */
export const useHouseholdStore = defineStore('household', () => {
  const current = ref<Household | null>(null)
  /** Não deu pra carregar (ex: sem internet). A tela de boas-vindas oferece tentar de novo. */
  const loadError = ref(false)

  let loadedFor: string | null = null
  let pending: Promise<void> | null = null

  async function fetchMine(userId: string): Promise<Household | null> {
    const { data, error } = await supabase
      .from('household_members')
      .select('role, household:households(id, name)')
      .eq('user_id', userId)
      .maybeSingle()
    if (error) throw error
    if (!data?.household) return null
    return {
      id: data.household.id,
      name: data.household.name,
      role: data.role === 'owner' ? 'owner' : 'member',
    }
  }

  async function fetchOrJoin(userId: string): Promise<Household | null> {
    const mine = await fetchMine(userId)
    if (mine) return mine
    // Primeiro login de quem foi convidado: entra na casa que fez o convite.
    const { data: joinedId, error } = await supabase.rpc('accept_household_invite')
    if (error) throw error
    return joinedId ? fetchMine(userId) : null
  }

  /** Carrega a casa uma vez por pessoa logada. Não lança erro: ele fica em loadError. */
  function load(): Promise<void> {
    const userId = useAuthStore().user?.id ?? null
    if (userId !== loadedFor) {
      loadedFor = userId
      pending = null
      current.value = null
      loadError.value = false
    }
    if (!userId) return Promise.resolve()

    pending ??= (async () => {
      loadError.value = false
      try {
        const household = await fetchOrJoin(userId)
        if (loadedFor === userId) current.value = household
      } catch {
        if (loadedFor === userId) {
          loadError.value = true
          pending = null
        }
      }
    })()
    return pending
  }

  function reload(): Promise<void> {
    pending = null
    return load()
  }

  async function create(name: string): Promise<void> {
    const { error } = await supabase.rpc('create_household', { p_name: name.trim() })
    if (error) throw error
    await reload()
  }

  return { current, loadError, load, reload, create }
})
