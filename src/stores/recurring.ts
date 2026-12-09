import { defineStore } from 'pinia'
import { ref, shallowRef } from 'vue'

import { buildRecurringIndex, findRecurring, type Recurring } from '@/lib/recurring'
import { listLinkedDescriptions, listRecurring } from '@/services/recurring'

import { useHouseholdStore } from './household'

/**
 * Recorrentes da casa e o índice pra achar a recorrente de uma movimentação pela descrição.
 * Carregadas uma vez; `refresh` depois de gravar algo com "Repete todo mês".
 */
export const useRecurringStore = defineStore('recurring', () => {
  const items = ref<Recurring[]>([])
  const index = shallowRef(new Map<string, string>())
  const loadError = ref(false)
  let loadedFor: string | null = null
  let pending: Promise<void> | null = null

  function load(): Promise<void> {
    const householdId = useHouseholdStore().current?.id ?? null
    if (householdId !== loadedFor) {
      loadedFor = householdId
      pending = null
      items.value = []
      index.value = new Map()
    }
    if (!householdId) return Promise.resolve()

    pending ??= (async () => {
      loadError.value = false
      try {
        const [rules, linked] = await Promise.all([
          listRecurring(householdId),
          listLinkedDescriptions(householdId),
        ])
        if (loadedFor !== householdId) return
        items.value = rules
        index.value = buildRecurringIndex(rules, linked)
      } catch {
        if (loadedFor !== householdId) return
        loadError.value = true
        pending = null
      }
    })()
    return pending
  }

  function refresh(): Promise<void> {
    pending = null
    return load()
  }

  /** Id da recorrente com essa descrição (e tipo), se houver. */
  function find(kind: string, description: string): string | null {
    return findRecurring(index.value, kind, description)
  }

  return { items, loadError, load, refresh, find }
})
