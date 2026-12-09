import { shiftMonth } from './dates'
import { toCents } from './money'

export interface MonthPoint {
  month: string
  income: number
  expense: number
}

/** Os `count` meses que terminam em `end`, do mais antigo pro mais novo. */
export function monthWindow(end: string, count: number): string[] {
  return Array.from({ length: count }, (_, index) => shiftMonth(end, index - count + 1))
}

/** Põe zero nos meses sem movimentação, pra o gráfico não pular meses. */
export function fillMonths(
  rows: { month: string; income: number; expense: number }[],
  months: string[],
): MonthPoint[] {
  const byMonth = new Map(rows.map((row) => [row.month, row]))
  return months.map((month) => {
    const row = byMonth.get(month)
    return { month, income: Number(row?.income ?? 0), expense: Number(row?.expense ?? 0) }
  })
}

export interface Change {
  /** Diferença em reais (calculada em centavos). */
  diff: number
  /** Variação em relação ao mês anterior (0.12 = 12%); null se o anterior era zero. */
  ratio: number | null
}

export interface MonthComparison {
  previousMonth: string
  income: Change
  expense: Change
}

function change(current: number, previous: number): Change {
  const currentCents = toCents(current)
  const previousCents = toCents(previous)
  return {
    diff: (currentCents - previousCents) / 100,
    ratio: previousCents === 0 ? null : (currentCents - previousCents) / previousCents,
  }
}

/** Último mês da lista comparado com o anterior. Null se o anterior não teve movimentação. */
export function compareWithPrevious(points: MonthPoint[]): MonthComparison | null {
  const current = points[points.length - 1]
  const previous = points[points.length - 2]
  if (!current || !previous || (previous.income === 0 && previous.expense === 0)) return null
  return {
    previousMonth: previous.month,
    income: change(current.income, previous.income),
    expense: change(current.expense, previous.expense),
  }
}

export interface CategorySlice {
  /** Id da categoria; null = sem categoria; "outras" = soma das menores. */
  id: string | null
  name: string
  total: number
  /** Parte do total (0 a 1). */
  share: number
}

export const OTHER_CATEGORIES_ID = 'outras'

/**
 * Categorias da maior pra menor. Passando de `max`, as menores viram "Outras categorias",
 * pra lista continuar fácil de ler.
 */
export function rankCategories(
  rows: { category_id: string | null; total: number }[],
  nameOf: (id: string) => string | null,
  max = 6,
): CategorySlice[] {
  const entries = rows
    .map((row) => ({
      id: row.category_id,
      name: row.category_id ? (nameOf(row.category_id) ?? 'Categoria removida') : 'Sem categoria',
      cents: toCents(Number(row.total)),
    }))
    .filter((entry) => entry.cents > 0)
    .sort((a, b) => b.cents - a.cents)

  const totalCents = entries.reduce((sum, entry) => sum + entry.cents, 0)
  if (totalCents === 0) return []

  let visible = entries
  if (entries.length > max) {
    const rest = entries.slice(max - 1)
    visible = [
      ...entries.slice(0, max - 1),
      {
        id: OTHER_CATEGORIES_ID,
        name: `Outras ${rest.length} categorias`,
        cents: rest.reduce((sum, entry) => sum + entry.cents, 0),
      },
    ]
  }
  return visible.map((entry) => ({
    id: entry.id,
    name: entry.name,
    total: entry.cents / 100,
    share: entry.cents / totalCents,
  }))
}
