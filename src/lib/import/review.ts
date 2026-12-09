import { toCents } from '@/lib/money'
import type { TransactionKind } from '@/lib/transactions'

import { looksLikeTransfer, suggestCategoryName } from './rules'
import { descriptionKey, normalizeText, stableHash } from './text'
import type { ParsedRow } from './types'

export type ReviewStatus = 'new' | 'imported' | 'similar' | 'ignored' | 'invalid'

export interface ReviewItem {
  key: string
  date: string
  description: string
  /** Valor positivo; o tipo diz se é despesa, receita ou transferência. */
  amount: number
  kind: TransactionKind
  categoryId: string | null
  externalId: string
  status: ReviewStatus
  /** Motivo, pra linhas ignoradas ou inválidas. */
  reason: string
  include: boolean
  /** "Repete todo mês". */
  recurring: boolean
  /** Recorrente que já existe com essa descrição (a linha entra nela). */
  recurringId: string | null
}

/** O que a casa já fez com essa descrição antes (categoria e tipo escolhidos). */
export interface CategoryHint {
  categoryId: string | null
  kind: TransactionKind
}

export interface BuildOptions {
  /** Gasto vem positivo no arquivo (fatura de cartão em CSV). */
  invertSign: boolean
  /** Por chave de descrição (descriptionKey). */
  hints: Map<string, CategoryHint>
  /** Acha o id da categoria pelo nome e tipo. */
  categoryIdByName: (name: string, kind: 'expense' | 'income') => string | null
  /** Acha a recorrente que já existe pra essa descrição e tipo. */
  findRecurring?: (kind: TransactionKind, description: string) => string | null
}

/** Transforma as linhas do arquivo em itens de revisão, com tipo e categoria sugeridos. */
export function buildReviewItems(rows: ParsedRow[], options: BuildOptions): ReviewItem[] {
  const occurrences = new Map<string, number>()

  return rows.map((row, index) => {
    const description = (row.description.trim() || 'Sem descrição').slice(0, 300)
    const base = {
      key: `linha-${index}`,
      date: row.date ?? '',
      description,
      amount: row.amount === null ? 0 : Math.abs(row.amount),
      kind: 'expense' as TransactionKind,
      categoryId: null as string | null,
      externalId: '',
      reason: '',
      include: false,
      recurring: false,
      recurringId: null as string | null,
    }

    if (normalizeText(description).startsWith('saldo')) {
      return { ...base, status: 'ignored', reason: 'Linha de saldo, não é movimentação' }
    }
    if (row.date === null) return { ...base, status: 'invalid', reason: 'Data não reconhecida' }
    if (row.amount === null) return { ...base, status: 'invalid', reason: 'Valor não reconhecido' }
    if (row.amount === 0) return { ...base, status: 'ignored', reason: 'Valor zerado' }

    // Id estável: o do banco, ou um gerado a partir da linha (o mesmo arquivo gera os mesmos ids).
    let externalId = row.externalId
    if (!externalId) {
      const lineKey = `${row.date}|${toCents(row.amount)}|${descriptionKey(description)}`
      const seen = occurrences.get(lineKey) ?? 0
      occurrences.set(lineKey, seen + 1)
      externalId = `h:${stableHash(`${lineKey}|${seen}`)}`
    }

    const signed = options.invertSign ? -row.amount : row.amount
    const signKind: 'expense' | 'income' = signed < 0 ? 'expense' : 'income'
    let kind: TransactionKind = looksLikeTransfer(description) ? 'transfer' : signKind
    let categoryId: string | null = null

    const hint = options.hints.get(descriptionKey(description))
    if (hint?.kind === 'transfer') {
      kind = 'transfer'
    } else if (hint && hint.kind === kind) {
      categoryId = hint.categoryId
    }
    if (kind !== 'transfer' && categoryId === null) {
      const name = suggestCategoryName(description, kind)
      categoryId = name ? options.categoryIdByName(name, kind) : null
    }

    // O que já é recorrente (Netflix, aluguel...) vem marcado como "Repete todo mês".
    const recurringId = options.findRecurring?.(kind, description) ?? null

    return {
      ...base,
      kind,
      categoryId,
      externalId,
      status: 'new',
      include: true,
      recurring: recurringId !== null,
      recurringId,
    }
  })
}

export interface ExistingTransaction {
  occurred_on: string
  amount: number
  account_id: string | null
  external_id: string | null
}

/**
 * Marca o que já está no banco: "imported" (mesma linha já importada nessa conta, não entra
 * de novo) e "similar" (mesma data e valor de um lançamento manual: pode ser o mesmo gasto,
 * fica desmarcado pra pessoa decidir).
 */
export function markDuplicates(
  items: ReviewItem[],
  existing: ExistingTransaction[],
  accountId: string | null,
): ReviewItem[] {
  const importedIds = new Set(
    existing
      .filter((transaction) => accountId && transaction.account_id === accountId)
      .map((transaction) => transaction.external_id),
  )
  const sameDayAmounts = new Set(
    existing
      .filter(
        (transaction) => transaction.account_id === null || transaction.account_id === accountId,
      )
      .map((transaction) => `${transaction.occurred_on}|${toCents(transaction.amount)}`),
  )

  return items.map((item) => {
    if (item.status === 'ignored' || item.status === 'invalid') return item
    const status: ReviewStatus = importedIds.has(item.externalId)
      ? 'imported'
      : sameDayAmounts.has(`${item.date}|${toCents(item.amount)}`)
        ? 'similar'
        : 'new'
    // Mesmo status: mantém o que a pessoa marcou ou desmarcou.
    if (status === item.status) return item
    return { ...item, status, include: status === 'new' }
  })
}

/** Totais das linhas marcadas, em reais (somados em centavos). */
export function selectionTotals(items: ReviewItem[]) {
  const cents = { income: 0, expense: 0, transfer: 0, count: 0 }
  for (const item of items) {
    if (!item.include) continue
    cents[item.kind] += toCents(item.amount)
    cents.count += 1
  }
  return {
    count: cents.count,
    income: cents.income / 100,
    expense: cents.expense / 100,
    transfer: cents.transfer / 100,
  }
}
