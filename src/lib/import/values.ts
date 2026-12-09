import { isISODate } from '@/lib/dates'

/**
 * Valor com sinal vindo do banco: "-45.90", "-45,90", "1.234,56", "R$ -12,00",
 * "(45,90)" (negativo), "45,90 D" (débito, negativo), "45,90 C" (crédito).
 * Devolve null se não der pra ler.
 */
export function parseSignedAmount(raw: string): number | null {
  let text = raw.trim()
  if (!text) return null
  let negative = false
  if (/^\(.*\)$/.test(text)) {
    negative = true
    text = text.slice(1, -1)
  }
  if (/\s*D$/i.test(text)) {
    negative = true
    text = text.replace(/\s*D$/i, '')
  } else {
    text = text.replace(/\s*C$/i, '')
  }
  text = text.replace(/R\$/i, '').replace(/\s/g, '')
  if (text.startsWith('-')) {
    negative = !negative
    text = text.slice(1)
  } else if (text.startsWith('+')) {
    text = text.slice(1)
  }
  if (!/^[\d.,]+$/.test(text)) return null

  const lastComma = text.lastIndexOf(',')
  const lastDot = text.lastIndexOf('.')
  let normalized: string
  if (lastComma >= 0 && lastDot >= 0) {
    // O separador que aparece por último é o decimal.
    normalized =
      lastComma > lastDot ? text.replace(/\./g, '').replace(',', '.') : text.replace(/,/g, '')
  } else if (lastComma >= 0) {
    if (text.indexOf(',') !== lastComma) return null
    normalized = text.replace(',', '.')
  } else {
    const dots = text.split('.').length - 1
    normalized = dots <= 1 ? text : text.replace(/\./g, '')
  }
  if (!/^\d+(\.\d+)?$/.test(normalized)) return null
  const value = Math.round(Number(normalized) * 100) / 100
  return negative ? -value : value
}

/** Data do extrato → "2026-12-09". Aceita dd/mm/aaaa, dd/mm/aa, dd-mm-aaaa e aaaa-mm-dd. */
export function parseStatementDate(raw: string): string | null {
  const text = raw.trim()
  let iso: string | null = null
  let match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})\b/.exec(text)
  if (match) {
    const [, day, month, year] = match as unknown as [string, string, string, string]
    const fullYear = year.length === 2 ? `20${year}` : year
    iso = `${fullYear}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
  } else {
    match = /^(\d{4})-(\d{2})-(\d{2})/.exec(text)
    if (match) iso = `${match[1]}-${match[2]}-${match[3]}`
  }
  return iso && isISODate(iso) ? iso : null
}
