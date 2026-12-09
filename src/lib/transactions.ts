import { formatCurrency } from './format'
import { toCents } from './money'

export type TransactionKind = 'expense' | 'income' | 'transfer'

export interface Transaction {
  id: string
  kind: TransactionKind
  amount: number
  occurred_on: string
  description: string
  notes: string | null
  category_id: string | null
  account_id: string | null
  recurring_id: string | null
  source: string
}

export const KIND_LABELS: Record<TransactionKind, string> = {
  expense: 'Despesa',
  income: 'Receita',
  transfer: 'Transferência',
}

export interface MonthTotals {
  income: number
  expense: number
  balance: number
}

/** Receitas, despesas e saldo. Transferência (ex: pagar a fatura) fica de fora. */
export function monthTotals(transactions: Transaction[]): MonthTotals {
  let income = 0
  let expense = 0
  for (const transaction of transactions) {
    if (transaction.kind === 'income') income += toCents(transaction.amount)
    if (transaction.kind === 'expense') expense += toCents(transaction.amount)
  }
  return { income: income / 100, expense: expense / 100, balance: (income - expense) / 100 }
}

/** Agrupa por dia mantendo a ordem da lista (mais recente primeiro). */
export function groupByDay(transactions: Transaction[]): { date: string; items: Transaction[] }[] {
  const groups: { date: string; items: Transaction[] }[] = []
  for (const transaction of transactions) {
    const last = groups[groups.length - 1]
    if (last?.date === transaction.occurred_on) last.items.push(transaction)
    else groups.push({ date: transaction.occurred_on, items: [transaction] })
  }
  return groups
}

/** "+R$ 3.400,00" (receita), "−R$ 412,35" (despesa), "R$ 50,00" (transferência). */
export function formatSignedAmount(kind: TransactionKind, amount: number): string {
  const value = formatCurrency(amount)
  if (kind === 'income') return `+${value}`
  if (kind === 'expense') return `−${value}`
  return value
}

/** Saldo com sinal: "−R$ 120,00" quando negativo. */
export function formatBalance(value: number): string {
  return value < 0 ? `−${formatCurrency(-value)}` : formatCurrency(value)
}
