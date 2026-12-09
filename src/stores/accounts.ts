import { defineStore } from 'pinia'
import { ref } from 'vue'

import { toAccountType, type Account, type AccountType } from '@/lib/accounts'
import { supabase } from '@/lib/supabase'

import { useHouseholdStore } from './household'

/** Contas da casa (conta corrente, cartão...), carregadas uma vez. */
export const useAccountsStore = defineStore('accounts', () => {
  const items = ref<Account[]>([])
  const loadError = ref(false)
  let loadedFor: string | null = null
  let pending: Promise<void> | null = null

  function load(): Promise<void> {
    const householdId = useHouseholdStore().current?.id ?? null
    if (householdId !== loadedFor) {
      loadedFor = householdId
      pending = null
      items.value = []
    }
    if (!householdId) return Promise.resolve()

    pending ??= (async () => {
      loadError.value = false
      const { data, error } = await supabase
        .from('accounts')
        .select('id, name, type')
        .eq('household_id', householdId)
        .eq('archived', false)
        .order('name')
      if (loadedFor !== householdId) return
      if (error) {
        loadError.value = true
        pending = null
        return
      }
      items.value = data.map((row) => ({ ...row, type: toAccountType(row.type) }))
    })()
    return pending
  }

  async function create(name: string, type: AccountType): Promise<Account> {
    const householdId = useHouseholdStore().current?.id
    if (!householdId) throw new Error('Sem casa')
    const { data, error } = await supabase
      .from('accounts')
      .insert({ household_id: householdId, name: name.trim(), type })
      .select('id, name, type')
      .single()
    if (error) throw error
    const account = { ...data, type: toAccountType(data.type) }
    items.value = [...items.value, account].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
    return account
  }

  async function update(id: string, name: string, type: AccountType): Promise<Account> {
    const { data, error } = await supabase
      .from('accounts')
      .update({ name: name.trim(), type })
      .eq('id', id)
      .select('id, name, type')
    if (error) throw error
    // Nenhuma linha: a conta foi apagada (ex: pela outra pessoa) enquanto a tela estava aberta.
    const row = data[0]
    if (!row) throw new Error('not_found')
    const account = { ...row, type: toAccountType(row.type) }
    items.value = items.value
      .map((item) => (item.id === id ? account : item))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
    return account
  }

  function nameOf(id: string | null): string | null {
    return id ? (items.value.find((account) => account.id === id)?.name ?? null) : null
  }

  return { items, loadError, load, create, update, nameOf }
})
