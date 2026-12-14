/**
 * Orçamento do mês: tudo o que a casa espera receber e pagar, linha por linha, marcado à mão
 * quando paga ou recebe. Não depende das movimentações nem do extrato.
 */

import { todayISO } from '@/lib/dates'
import { MAX_AMOUNT, parseAmount, toCents } from '@/lib/money'

export type BudgetKind = 'expense' | 'income'

export interface BudgetEntry {
  id: string
  /** "2026-12". */
  month: string
  kind: BudgetKind
  description: string
  /** Valor previsto. */
  amount: number
  /** Valor que saiu ou entrou de fato, quando foi diferente do previsto. */
  paidAmount: number | null
  dueDay: number | null
  categoryId: string | null
  paid: boolean
  paidAt: string | null
  createdAt: string
}

/** Quanto a linha pesa no mês: o valor pago de fato (se marcou e informou) ou o previsto. */
export function entryValue(entry: BudgetEntry): number {
  return entry.paid ? (entry.paidAmount ?? entry.amount) : entry.amount
}

export interface KindTotals {
  /** Tudo do mês (pago pelo valor real, em aberto pelo previsto). */
  total: number
  /** Já pago ou recebido. */
  done: number
  /** Ainda em aberto. */
  open: number
  /** Soma dos valores previstos, sem considerar o que mudou ao pagar. */
  planned: number
}

export interface BudgetSummary {
  income: KindTotals
  expense: KindTotals
  /** O que sobra no fim do mês, contando o que já foi pago pelo valor real. */
  balance: number
  /** O que sobraria se tudo saísse pelo valor previsto. */
  plannedBalance: number
}

function kindTotals(entries: BudgetEntry[]): KindTotals {
  let total = 0
  let done = 0
  let planned = 0
  for (const entry of entries) {
    const value = toCents(entryValue(entry))
    total += value
    if (entry.paid) done += value
    planned += toCents(entry.amount)
  }
  return { total: total / 100, done: done / 100, open: (total - done) / 100, planned: planned / 100 }
}

/** Somas do mês, em centavos pra não acumular erro de arredondamento. */
export function summarizeBudget(entries: BudgetEntry[]): BudgetSummary {
  const income = kindTotals(entries.filter((entry) => entry.kind === 'income'))
  const expense = kindTotals(entries.filter((entry) => entry.kind === 'expense'))
  return {
    income,
    expense,
    balance: (toCents(income.total) - toCents(expense.total)) / 100,
    plannedBalance: (toCents(income.planned) - toCents(expense.planned)) / 100,
  }
}

const collator = new Intl.Collator('pt-BR', { sensitivity: 'base' })

/** Em aberto primeiro (pelo dia de vencimento; sem dia por último), depois os já pagos. */
export function sortEntries(entries: BudgetEntry[]): BudgetEntry[] {
  return [...entries].sort(
    (a, b) =>
      Number(a.paid) - Number(b.paid) ||
      (a.dueDay ?? 99) - (b.dueDay ?? 99) ||
      collator.compare(a.description, b.description),
  )
}

const paidDayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/**
 * Situação da linha em texto: "Vence dia 10", "Venceu dia 5", "Vence hoje", "Pago dia 3",
 * "Entra dia 5", "Recebido dia 5". Sem dia e em aberto: "Sem dia certo".
 */
export function entryStatus(entry: BudgetEntry, today = todayISO()): string {
  const income = entry.kind === 'income'
  if (entry.paid) {
    const label = income ? 'Recebido' : 'Pago'
    if (!entry.paidAt) return label
    const date = paidDayFormatter.format(new Date(entry.paidAt))
    if (date.slice(0, 7) !== entry.month) {
      return `${label} em ${date.slice(8, 10)}/${date.slice(5, 7)}`
    }
    return `${label} dia ${Number(date.slice(8, 10))}`
  }
  if (entry.dueDay === null) return 'Sem dia certo'
  const thisMonth = today.slice(0, 7)
  if (entry.month === thisMonth) {
    const day = Number(today.slice(8, 10))
    if (entry.dueDay === day) return income ? 'Entra hoje' : 'Vence hoje'
    if (entry.dueDay < day) return income ? `Era pra entrar dia ${entry.dueDay}` : `Venceu dia ${entry.dueDay}`
  } else if (entry.month < thisMonth) {
    return income ? `Era pra entrar dia ${entry.dueDay}` : `Venceu dia ${entry.dueDay}`
  }
  return income ? `Entra dia ${entry.dueDay}` : `Vence dia ${entry.dueDay}`
}

/** Venceu e não foi marcado como pago (só despesas do mês atual ou de meses passados). */
export function isOverdue(entry: BudgetEntry, today = todayISO()): boolean {
  if (entry.paid || entry.kind !== 'expense' || entry.dueDay === null) return false
  const thisMonth = today.slice(0, 7)
  if (entry.month < thisMonth) return true
  return entry.month === thisMonth && entry.dueDay < Number(today.slice(8, 10))
}

export interface BudgetDraft {
  kind: BudgetKind
  description: string
  amount: string
  dueDay: string
  categoryId: string
  paid: boolean
  paidAmount: string
}

export interface BudgetInput {
  kind: BudgetKind
  description: string
  amount: number
  dueDay: number | null
  categoryId: string | null
  paid: boolean
  paidAmount: number | null
}

export interface BudgetDraftErrors {
  description: string
  amount: string
  dueDay: string
  paidAmount: string
}

const AMOUNT_ERROR = 'Digite um valor maior que zero, como 1.250,00.'

/** Confere o formulário. Devolve os erros (texto vazio = ok) e a linha pronta pra gravar. */
export function validateBudgetDraft(draft: BudgetDraft): {
  errors: BudgetDraftErrors
  value: BudgetInput | null
} {
  const description = draft.description.trim().replace(/\s+/g, ' ')
  const amount = parseAmount(draft.amount)
  const dueText = draft.dueDay.trim()
  const dueDay = dueText === '' ? null : /^\d{1,2}$/.test(dueText) ? Number(dueText) : NaN
  const paidText = draft.paid ? draft.paidAmount.trim() : ''
  const paidAmount = paidText === '' ? null : parseAmount(paidText)

  const errors: BudgetDraftErrors = {
    description: description ? '' : 'Escreva o que é (ex: Aluguel, Salário).',
    amount: amount === null ? AMOUNT_ERROR : '',
    dueDay:
      dueDay === null || (Number.isInteger(dueDay) && dueDay >= 1 && dueDay <= 31)
        ? ''
        : 'Use um dia de 1 a 31, ou deixe em branco.',
    paidAmount: paidText !== '' && paidAmount === null ? AMOUNT_ERROR : '',
  }
  if (Object.values(errors).some(Boolean) || amount === null) return { errors, value: null }

  return {
    errors,
    value: {
      kind: draft.kind,
      description: description.slice(0, 120),
      amount,
      dueDay,
      categoryId: draft.categoryId || null,
      paid: draft.paid,
      // Valor real igual ao previsto não precisa ficar guardado.
      paidAmount:
        paidAmount !== null && toCents(paidAmount) !== toCents(amount)
          ? Math.min(paidAmount, MAX_AMOUNT)
          : null,
    },
  }
}
