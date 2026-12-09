const TIME_ZONE = 'America/Sao_Paulo'

const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]
const WEEKDAYS = [
  'domingo',
  'segunda-feira',
  'terça-feira',
  'quarta-feira',
  'quinta-feira',
  'sexta-feira',
  'sábado',
]

const isoDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** Hoje no horário de Brasília: "2026-12-09". */
export function todayISO(now = new Date()): string {
  return isoDateFormatter.format(now)
}

/** Mês atual no horário de Brasília: "2026-12". */
export function currentMonth(now = new Date()): string {
  return todayISO(now).slice(0, 7)
}

/** Confere se o texto é um mês no formato "2026-12". */
export function isMonth(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
}

/** Confere se o texto é uma data de calendário válida, "2026-12-09". */
export function isISODate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return false
  const [, year, month, day] = match.map(Number) as [number, number, number, number]
  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  )
}

/** "2026-12" + 1 → "2027-01". */
export function shiftMonth(month: string, delta: number): string {
  const [year, monthNumber] = month.split('-').map(Number) as [number, number]
  const index = year * 12 + (monthNumber - 1) + delta
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`
}

/** Primeiro dia do mês e primeiro dia do mês seguinte, pra filtrar [início, fim). */
export function monthRange(month: string): { start: string; end: string } {
  return { start: `${month}-01`, end: `${shiftMonth(month, 1)}-01` }
}

/** "2026-12" → "Dezembro de 2026". */
export function formatMonth(month: string): string {
  const [year, monthNumber] = month.split('-').map(Number) as [number, number]
  return `${capitalize(MONTHS[monthNumber - 1] ?? '')} de ${year}`
}

function shiftDay(isoDate: string, delta: number): string {
  const [year, month, day] = isoDate.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(year, month - 1, day + delta)).toISOString().slice(0, 10)
}

/** Título do dia na lista: "Hoje", "Ontem" ou "Segunda-feira, 7 de dezembro". */
export function formatDayHeading(isoDate: string, today = todayISO()): string {
  if (isoDate === today) return 'Hoje'
  if (isoDate === shiftDay(today, -1)) return 'Ontem'
  const [year, month, day] = isoDate.split('-').map(Number) as [number, number, number]
  const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()] ?? ''
  return `${capitalize(weekday)}, ${day} de ${MONTHS[month - 1]}`
}

/** "2026-12" → "dez" (eixo de gráfico). */
export function formatMonthShort(month: string): string {
  const monthNumber = Number(month.split('-')[1])
  return (MONTHS[monthNumber - 1] ?? '').slice(0, 3)
}
