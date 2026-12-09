import type { StatementFormat } from '@/lib/import'
import type { CategoryHint, ExistingTransaction, ReviewItem } from '@/lib/import/review'
import { descriptionKey } from '@/lib/import/text'
import { supabase } from '@/lib/supabase'
import type { TransactionKind } from '@/lib/transactions'

export interface ImportResult {
  importId: string | null
  imported: number
  skipped: number
}

export interface ImportRecord {
  id: string
  fileName: string
  importedRows: number
  createdAt: string
  accountName: string | null
}

/** Grava as linhas marcadas numa única operação (tudo ou nada). */
export async function importTransactions(
  accountId: string,
  fileName: string,
  format: StatementFormat,
  items: ReviewItem[],
): Promise<ImportResult> {
  const rows = items.map((item) => ({
    kind: item.kind,
    amount: item.amount,
    occurred_on: item.date,
    description: item.description,
    category_id: item.kind === 'transfer' ? null : item.categoryId,
    external_id: item.externalId,
    recurring: item.kind !== 'transfer' && item.recurring,
    recurring_id: item.recurring ? item.recurringId : null,
  }))
  const { data, error } = await supabase.rpc('import_transactions', {
    p_account_id: accountId,
    p_file_name: fileName,
    p_file_format: format,
    p_rows: rows,
  })
  if (error) throw error
  const result = (data ?? {}) as { import_id?: string | null; imported?: number; skipped?: number }
  return {
    importId: result.import_id ?? null,
    imported: result.imported ?? 0,
    skipped: result.skipped ?? 0,
  }
}

/** Movimentações já salvas no período do arquivo, pra detectar duplicatas. */
export async function fetchExistingInRange(
  householdId: string,
  start: string,
  end: string,
): Promise<ExistingTransaction[]> {
  const { data, error } = await supabase
    .from('transactions')
    .select('occurred_on, amount, account_id, external_id')
    .eq('household_id', householdId)
    .gte('occurred_on', start)
    .lte('occurred_on', end)
    .limit(10000)
  if (error) throw error
  return data.map((row) => ({ ...row, amount: Number(row.amount) }))
}

/**
 * O que a casa já escolheu pra cada descrição (categoria e tipo), das movimentações mais
 * recentes. Assim a próxima importação já vem categorizada do jeito de vocês.
 */
export async function fetchCategoryHints(householdId: string): Promise<Map<string, CategoryHint>> {
  const { data, error } = await supabase
    .from('transactions')
    .select('description, category_id, kind')
    .eq('household_id', householdId)
    .or('category_id.not.is.null,kind.eq.transfer')
    .order('created_at', { ascending: false })
    .limit(2000)
  if (error) throw error
  const hints = new Map<string, CategoryHint>()
  for (const row of data) {
    const key = descriptionKey(row.description)
    if (key && !hints.has(key)) {
      hints.set(key, { categoryId: row.category_id, kind: row.kind as TransactionKind })
    }
  }
  return hints
}

export async function listImports(householdId: string): Promise<ImportRecord[]> {
  const { data, error } = await supabase
    .from('imports')
    .select('id, file_name, imported_rows, created_at, account:accounts(name)')
    .eq('household_id', householdId)
    .order('created_at', { ascending: false })
    .limit(20)
  if (error) throw error
  return data.map((row) => ({
    id: row.id,
    fileName: row.file_name,
    importedRows: row.imported_rows,
    createdAt: row.created_at,
    accountName: row.account?.name ?? null,
  }))
}

/** Desfaz a importação: apaga o registro e, junto, todas as movimentações que vieram dela. */
export async function undoImport(id: string): Promise<void> {
  const { error } = await supabase.from('imports').delete().eq('id', id)
  if (error) throw error
}
