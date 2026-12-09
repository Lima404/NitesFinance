import { computed, ref, watch, type Ref } from 'vue'

import { groupByDay, monthTotals, type Transaction } from '@/lib/transactions'
import { listTransactions } from '@/services/transactions'
import { useCategoriesStore } from '@/stores/categories'
import { useHouseholdStore } from '@/stores/household'

/** Movimentações de um mês, com totais e agrupamento por dia. Recarrega quando o mês muda. */
export function useMonthTransactions(month: Readonly<Ref<string>>) {
  const household = useHouseholdStore()
  const categories = useCategoriesStore()

  const items = ref<Transaction[]>([])
  const loading = ref(true)
  const error = ref(false)
  let requestId = 0

  async function reload() {
    const householdId = household.current?.id
    if (!householdId) return
    const id = ++requestId
    loading.value = true
    error.value = false
    try {
      const [data] = await Promise.all([
        listTransactions(householdId, month.value),
        categories.load(),
      ])
      if (id === requestId) items.value = data
    } catch {
      if (id === requestId) error.value = true
    } finally {
      if (id === requestId) loading.value = false
    }
  }

  watch(
    month,
    () => {
      items.value = []
      void reload()
    },
    { immediate: true },
  )

  const totals = computed(() => monthTotals(items.value))
  const groups = computed(() => groupByDay(items.value))

  return { items, loading, error, totals, groups, reload }
}
