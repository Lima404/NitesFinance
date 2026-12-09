import { monthRange } from '@/lib/dates'
import { fillMonths, monthWindow, type MonthPoint } from '@/lib/reports'
import { supabase } from '@/lib/supabase'

/** Receitas e despesas de cada mês da janela (somadas no banco; transferências ficam de fora). */
export async function fetchMonthlyTotals(
  householdId: string,
  endMonth: string,
  count: number,
): Promise<MonthPoint[]> {
  const months = monthWindow(endMonth, count)
  const { data, error } = await supabase.rpc('monthly_totals', {
    p_household_id: householdId,
    p_from: monthRange(months[0]!).start,
    p_to: monthRange(endMonth).end,
  })
  if (error) throw error
  return fillMonths(data ?? [], months)
}

/** Total de despesas por categoria no mês (category_id null = sem categoria). */
export async function fetchExpensesByCategory(householdId: string, month: string) {
  const { start, end } = monthRange(month)
  const { data, error } = await supabase.rpc('category_totals', {
    p_household_id: householdId,
    p_from: start,
    p_to: end,
    p_kind: 'expense',
  })
  if (error) throw error
  return (data ?? []).map((row) => ({
    category_id: row.category_id as string | null,
    total: Number(row.total),
  }))
}
