import { monthRange } from '@/lib/dates'
import { supabase } from '@/lib/supabase'
import type { Transaction, TransactionKind } from '@/lib/transactions'
import type { Database } from '@/types/database'

const COLUMNS =
  'id, kind, amount, occurred_on, description, notes, category_id, account_id, recurring_id, source'

export interface TransactionInput {
  kind: TransactionKind
  amount: number
  occurred_on: string
  description: string
  category_id: string | null
  notes: string | null
  /** "Repete todo mês": fica ligada a uma recorrente. */
  recurring: boolean
  /** Recorrente com a mesma descrição, quando o app achou uma. */
  recurring_id: string | null
}

/** Movimentações do mês, da mais recente pra mais antiga. */
export async function listTransactions(householdId: string, month: string): Promise<Transaction[]> {
  const { start, end } = monthRange(month)
  const { data, error } = await supabase
    .from('transactions')
    .select(COLUMNS)
    .eq('household_id', householdId)
    .gte('occurred_on', start)
    .lt('occurred_on', end)
    .order('occurred_on', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) throw error
  return data.map((row) => ({
    ...row,
    kind: row.kind as TransactionKind,
    amount: Number(row.amount),
  }))
}

/**
 * Cria (id nulo) ou edita uma movimentação pela função `save_transaction`, que grava junto a
 * ligação com a recorrente: ou entra tudo, ou nada.
 */
export async function saveTransaction(
  householdId: string,
  id: string | null,
  input: TransactionInput,
): Promise<string> {
  // O gerador de tipos não marca argumento que aceita nulo; o banco aceita nesses campos.
  const args = {
    p_household_id: householdId,
    p_transaction_id: id,
    p_kind: input.kind,
    p_amount: input.amount,
    p_occurred_on: input.occurred_on,
    p_description: input.description,
    p_category_id: input.category_id,
    p_notes: input.notes,
    p_recurring: input.recurring,
    p_recurring_id: input.recurring_id,
  } as Database['public']['Functions']['save_transaction']['Args']
  const { data, error } = await supabase.rpc('save_transaction', args)
  if (error) {
    // A movimentação foi excluída (ex: pela outra pessoa) enquanto estava aberta.
    if (error.code === 'P0002') throw new Error('not_found')
    throw error
  }
  return data
}

export async function deleteTransaction(id: string) {
  const { error } = await supabase.from('transactions').delete().eq('id', id)
  if (error) throw error
}
