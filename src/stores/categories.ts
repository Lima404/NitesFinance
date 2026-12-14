import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

import { supabase } from '@/lib/supabase'

import { useHouseholdStore } from './household'

export interface Category {
  id: string
  name: string
  kind: 'expense' | 'income'
  archived: boolean
}

/** "Outros" sempre por último; o resto em ordem alfabética. */
function compareCategories(a: Category, b: Category): number {
  if (a.name === 'Outros') return 1
  if (b.name === 'Outros') return -1
  return a.name.localeCompare(b.name, 'pt-BR')
}

/** Categorias da casa, carregadas uma vez. */
export const useCategoriesStore = defineStore('categories', () => {
  const items = ref<Category[]>([])
  /** A última tentativa de carregar falhou (a tela de Categorias mostra o erro). */
  const failed = ref(false)
  let loadedFor: string | null = null
  let pending: Promise<void> | null = null

  const byId = computed(() => new Map(items.value.map((category) => [category.id, category])))

  /** Não lança erro: sem categorias, o formulário segue com "Sem categoria". */
  function load(): Promise<void> {
    const householdId = useHouseholdStore().current?.id ?? null
    if (householdId !== loadedFor) {
      loadedFor = householdId
      pending = null
      items.value = []
    }
    if (!householdId) return Promise.resolve()

    pending ??= (async () => {
      const { data, error } = await supabase
        .from('categories')
        .select('id, name, kind, archived')
        .eq('household_id', householdId)
      if (loadedFor !== householdId) return
      if (error) {
        pending = null
        failed.value = true
        return
      }
      failed.value = false
      items.value = data
        .map((row) => ({ ...row, kind: row.kind === 'income' ? 'income' : 'expense' }) as Category)
        .sort(compareCategories)
    })()
    return pending
  }

  /** Categorias ativas de um tipo (mais a atual, se estiver arquivada). */
  function forKind(kind: 'expense' | 'income', currentId?: string | null): Category[] {
    return items.value.filter(
      (category) => category.kind === kind && (!category.archived || category.id === currentId),
    )
  }

  function nameOf(id: string | null): string | null {
    return id ? (byId.value.get(id)?.name ?? null) : null
  }

  /** Coloca (ou troca) a categoria na lista depois de gravar no banco. */
  function upsert(row: { id: string; name: string; kind: string; archived: boolean }) {
    const category: Category = { ...row, kind: row.kind === 'income' ? 'income' : 'expense' }
    items.value = [...items.value.filter((item) => item.id !== row.id), category].sort(
      compareCategories,
    )
  }

  function remove(id: string) {
    items.value = items.value.filter((item) => item.id !== id)
  }

  return { items, failed, load, forKind, nameOf, upsert, remove }
})
