import type { CategoryKind } from '@/lib/categories'
import { supabase } from '@/lib/supabase'

export interface CategoryRow {
  id: string
  name: string
  kind: string
  archived: boolean
}

const COLUMNS = 'id, name, kind, archived'

/** Erro do banco por nome repetido vira 'duplicate'; o resto segue como veio. */
function mapError(error: { code?: string }): Error | { code?: string } {
  return error.code === '23505' ? new Error('duplicate') : error
}

export async function addCategory(
  householdId: string,
  name: string,
  kind: CategoryKind,
): Promise<CategoryRow> {
  const { data, error } = await supabase
    .from('categories')
    .insert({ household_id: householdId, name, kind })
    .select(COLUMNS)
    .single()
  if (error) throw mapError(error)
  return data
}

export async function updateCategory(
  id: string,
  changes: { name?: string; archived?: boolean },
): Promise<CategoryRow> {
  const { data, error } = await supabase
    .from('categories')
    .update(changes)
    .eq('id', id)
    .select(COLUMNS)
  if (error) throw mapError(error)
  if (data.length === 0) throw new Error('not_found')
  return data[0]!
}

/** Apaga a categoria. Movimentações, recorrentes e linhas do orçamento dela ficam sem categoria. */
export async function deleteCategory(id: string): Promise<void> {
  const { error } = await supabase.from('categories').delete().eq('id', id)
  if (error) throw error
}

/** Quantas movimentações usam cada categoria (pra avisar antes de excluir). */
export async function countCategoryUse(householdId: string): Promise<Map<string, number>> {
  const { data, error } = await supabase
    .from('categories')
    .select('id, transactions(count)')
    .eq('household_id', householdId)
  if (error) throw error
  const counts = new Map<string, number>()
  for (const row of data as unknown as { id: string; transactions: { count: number }[] }[]) {
    counts.set(row.id, row.transactions[0]?.count ?? 0)
  }
  return counts
}
