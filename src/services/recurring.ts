import { monthRange } from '@/lib/dates'
import type { LinkedDescription, Recurring } from '@/lib/recurring'
import { supabase } from '@/lib/supabase'

/** Todas as recorrentes da casa (ativas e paradas), em ordem alfabética. */
export async function listRecurring(householdId: string): Promise<Recurring[]> {
  const { data, error } = await supabase
    .from('recurring_transactions')
    .select('id, description, kind, amount, day_of_month, category_id, active')
    .eq('household_id', householdId)
    .order('description')
  if (error) throw error
  return data.map((row) => ({
    id: row.id,
    description: row.description,
    kind: row.kind === 'income' ? 'income' : 'expense',
    amount: Number(row.amount),
    dayOfMonth: row.day_of_month,
    categoryId: row.category_id,
    active: row.active,
  }))
}

/** Descrições das movimentações já ligadas a uma recorrente (as mais recentes primeiro). */
export async function listLinkedDescriptions(householdId: string): Promise<LinkedDescription[]> {
  const { data, error } = await supabase
    .from('transactions')
    .select('description, kind, recurring_id')
    .eq('household_id', householdId)
    .not('recurring_id', 'is', null)
    .order('created_at', { ascending: false })
    .limit(2000)
  if (error) throw error
  return data.flatMap((row) =>
    row.recurring_id
      ? [{ description: row.description, kind: row.kind, recurringId: row.recurring_id }]
      : [],
  )
}

/** Recorrentes que já têm movimentação no mês, com a data em que apareceram. */
export async function listLaunchedInMonth(
  householdId: string,
  month: string,
): Promise<Map<string, string>> {
  const { start, end } = monthRange(month)
  const { data, error } = await supabase
    .from('transactions')
    .select('recurring_id, occurred_on')
    .eq('household_id', householdId)
    .not('recurring_id', 'is', null)
    .gte('occurred_on', start)
    .lt('occurred_on', end)
    .order('occurred_on')
  if (error) throw error
  const launched = new Map<string, string>()
  for (const row of data) {
    if (row.recurring_id && !launched.has(row.recurring_id)) {
      launched.set(row.recurring_id, row.occurred_on)
    }
  }
  return launched
}

/** Para de repetir: sai da lista (as movimentações já lançadas continuam). */
export async function stopRecurring(id: string): Promise<void> {
  const { error } = await supabase.from('recurring_transactions').update({ active: false }).eq('id', id)
  if (error) throw error
}
