import type { BudgetEntry, BudgetInput } from '@/lib/budget'
import { supabase } from '@/lib/supabase'

const COLUMNS =
  'id, month, kind, description, amount, paid_amount, due_day, category_id, paid, paid_at, created_at'

interface Row {
  id: string
  month: string
  kind: string
  description: string
  amount: number
  paid_amount: number | null
  due_day: number | null
  category_id: string | null
  paid: boolean
  paid_at: string | null
  created_at: string
}

function toEntry(row: Row): BudgetEntry {
  return {
    id: row.id,
    month: row.month.slice(0, 7),
    kind: row.kind === 'income' ? 'income' : 'expense',
    description: row.description,
    amount: Number(row.amount),
    paidAmount: row.paid_amount === null ? null : Number(row.paid_amount),
    dueDay: row.due_day,
    categoryId: row.category_id,
    paid: row.paid,
    paidAt: row.paid_at,
    createdAt: row.created_at,
  }
}

/** "2026-12" → "2026-12-01", como a coluna month guarda. */
function monthDate(month: string): string {
  return `${month}-01`
}

/** Linhas do orçamento de um mês. */
export async function listBudget(householdId: string, month: string): Promise<BudgetEntry[]> {
  const { data, error } = await supabase
    .from('budget_entries')
    .select(COLUMNS)
    .eq('household_id', householdId)
    .eq('month', monthDate(month))
    .order('created_at')
  if (error) throw error
  return data.map(toEntry)
}

/** Último mês antes de `month` que tem orçamento (pra oferecer copiar). null se nenhum. */
export async function findPreviousBudgetMonth(
  householdId: string,
  month: string,
): Promise<string | null> {
  const { data, error } = await supabase
    .from('budget_entries')
    .select('month')
    .eq('household_id', householdId)
    .lt('month', monthDate(month))
    .order('month', { ascending: false })
    .limit(1)
  if (error) throw error
  return data[0]?.month.slice(0, 7) ?? null
}

/**
 * Começa o orçamento do mês copiando outro mês (linhas em aberto) ou, sem `copyFrom`, com as
 * recorrentes ativas. Devolve quantas linhas entraram.
 */
export async function fillBudgetMonth(
  householdId: string,
  month: string,
  copyFrom: string | null,
): Promise<number> {
  const { data, error } = await supabase.rpc('fill_budget_month', {
    p_household_id: householdId,
    p_month: monthDate(month),
    ...(copyFrom ? { p_copy_from: monthDate(copyFrom) } : {}),
  })
  if (error) throw error
  return data
}

function toColumns(input: BudgetInput, wasPaid: boolean, paidAt: string | null) {
  return {
    kind: input.kind,
    description: input.description.trim(),
    amount: input.amount,
    due_day: input.dueDay,
    category_id: input.categoryId,
    paid: input.paid,
    paid_amount: input.paid ? input.paidAmount : null,
    // Mantém o dia em que foi marcado; marca agora se acabou de ser pago.
    paid_at: input.paid ? (wasPaid && paidAt ? paidAt : new Date().toISOString()) : null,
  }
}

export async function addBudgetEntry(
  householdId: string,
  month: string,
  input: BudgetInput,
): Promise<BudgetEntry> {
  const { data, error } = await supabase
    .from('budget_entries')
    .insert({ household_id: householdId, month: monthDate(month), ...toColumns(input, false, null) })
    .select(COLUMNS)
    .single()
  if (error) throw error
  return toEntry(data)
}

export async function updateBudgetEntry(
  entry: BudgetEntry,
  input: BudgetInput,
): Promise<BudgetEntry> {
  const { data, error } = await supabase
    .from('budget_entries')
    .update(toColumns(input, entry.paid, entry.paidAt))
    .eq('id', entry.id)
    .select(COLUMNS)
  if (error) throw error
  if (data.length === 0) throw new Error('not_found')
  return toEntry(data[0]!)
}

/** Marca como pago/recebido pelo valor previsto (ou desmarca). */
export async function setBudgetPaid(id: string, paid: boolean): Promise<BudgetEntry> {
  const { data, error } = await supabase
    .from('budget_entries')
    .update({ paid, paid_at: paid ? new Date().toISOString() : null, paid_amount: null })
    .eq('id', id)
    .select(COLUMNS)
  if (error) throw error
  if (data.length === 0) throw new Error('not_found')
  return toEntry(data[0]!)
}

export async function deleteBudgetEntry(id: string): Promise<void> {
  const { error } = await supabase.from('budget_entries').delete().eq('id', id)
  if (error) throw error
}
