import { descriptionKey } from './import/text'
import { toCents } from './money'

/** Despesa (ou receita) que se repete todo mês. Valor e dia são os da ocorrência mais recente. */
export interface Recurring {
  id: string
  description: string
  kind: 'expense' | 'income'
  amount: number
  dayOfMonth: number
  categoryId: string | null
  active: boolean
}

/** Movimentação já ligada a uma recorrente: a descrição dela também identifica a recorrente. */
export interface LinkedDescription {
  description: string
  kind: string
  recurringId: string
}

function key(kind: string, description: string): string {
  return `${kind}|${descriptionKey(description)}`
}

/**
 * Índice pra achar a recorrente de uma movimentação pela descrição ("Netflix.com" e
 * "NETFLIX.COM 12/11" dão na mesma). Vale a descrição da recorrente e a de cada movimentação
 * já ligada a ela (o extrato pode escrever diferente do nome que vocês deram). Ativas primeiro.
 */
export function buildRecurringIndex(
  rules: Recurring[],
  linked: LinkedDescription[],
): Map<string, string> {
  const index = new Map<string, string>()
  const byId = new Map(rules.map((rule) => [rule.id, rule]))
  const ordered = [...rules].sort((a, b) => Number(b.active) - Number(a.active))
  for (const rule of ordered) {
    const k = key(rule.kind, rule.description)
    if (descriptionKey(rule.description) && !index.has(k)) index.set(k, rule.id)
  }
  for (const item of linked) {
    const rule = byId.get(item.recurringId)
    if (!rule) continue
    const k = key(item.kind, item.description)
    const current = index.get(k)
    // Não troca uma ativa por uma parada.
    if (descriptionKey(item.description) && (!current || (!byId.get(current)?.active && rule.active))) {
      index.set(k, rule.id)
    }
  }
  return index
}

export function findRecurring(
  index: Map<string, string>,
  kind: string,
  description: string,
): string | null {
  if (kind !== 'expense' && kind !== 'income') return null
  if (!descriptionKey(description)) return null
  return index.get(key(kind, description)) ?? null
}

export interface RecurringSummary {
  /** Soma das despesas recorrentes ativas: o que já sai todo mês. */
  monthly: number
  /** Parte disso que já foi lançada no mês. */
  launched: number
  /** Parte que ainda não apareceu no mês. */
  pending: number
}

/** Totais das despesas recorrentes ativas, separando o que já foi lançado no mês. */
export function summarizeRecurring(rules: Recurring[], launchedIds: Set<string>): RecurringSummary {
  let monthly = 0
  let launched = 0
  for (const rule of rules) {
    if (!rule.active || rule.kind !== 'expense') continue
    const cents = toCents(rule.amount)
    monthly += cents
    if (launchedIds.has(rule.id)) launched += cents
  }
  return { monthly: monthly / 100, launched: launched / 100, pending: (monthly - launched) / 100 }
}
