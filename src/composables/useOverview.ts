import { ref, watch, type Ref } from 'vue'

import type { MonthPoint } from '@/lib/reports'
import { fetchExpensesByCategory, fetchMonthlyTotals } from '@/services/reports'
import { useHouseholdStore } from '@/stores/household'

export const OVERVIEW_MONTHS = 6

/** Dados dos gráficos da Visão geral: últimos meses e despesas por categoria do mês. */
export function useOverview(month: Readonly<Ref<string>>) {
  const household = useHouseholdStore()
  const points = ref<MonthPoint[]>([])
  const categories = ref<{ category_id: string | null; total: number }[]>([])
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
      const [monthly, byCategory] = await Promise.all([
        fetchMonthlyTotals(householdId, month.value, OVERVIEW_MONTHS),
        fetchExpensesByCategory(householdId, month.value),
      ])
      if (id !== requestId) return
      points.value = monthly
      categories.value = byCategory
    } catch {
      if (id === requestId) error.value = true
    } finally {
      if (id === requestId) loading.value = false
    }
  }

  watch(month, reload, { immediate: true })

  return { points, categories, loading, error, reload }
}
