const currencyFormatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

/** 1240.5 → "R$ 1.240,50" */
export function formatCurrency(value: number): string {
  return currencyFormatter.format(value)
}

/** "2026-12-05" → "05/12/2026". Datas de movimentação são de calendário, sem fuso. */
export function formatDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate)
  if (!match) return isoDate
  const [, year, month, day] = match
  return `${day}/${month}/${year}`
}

const timestampDateFormatter = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeZone: 'America/Sao_Paulo',
})

/** Momento salvo pelo banco (ex: created_at) → dia no horário de Brasília, "09/12/2026". */
export function formatTimestampDate(isoTimestamp: string): string {
  const date = new Date(isoTimestamp)
  return Number.isNaN(date.getTime()) ? isoTimestamp : timestampDateFormatter.format(date)
}

const compactCurrencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  notation: 'compact',
  maximumFractionDigits: 1,
})

/** Pra eixo de gráfico: 2500 → "R$ 2,5 mil". */
export function formatCurrencyCompact(value: number): string {
  return compactCurrencyFormatter.format(value)
}

/** 0.123 → "12%". */
export function formatPercent(ratio: number): string {
  return `${Math.round(ratio * 100)}%`
}
