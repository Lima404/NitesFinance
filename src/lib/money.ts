/** Maior valor que cabe na coluna amount (numeric(14,2)). */
export const MAX_AMOUNT = 999_999_999_999.99

/**
 * Lê um valor digitado no padrão brasileiro. Aceita "45", "45,9", "1.234,56", "1234.56"
 * e "R$ 1.234,56". Devolve o número (sempre maior que zero) ou null se não der pra ler.
 */
export function parseAmount(input: string): number | null {
  const text = input.replace(/R\$/i, '').replace(/\s/g, '')
  if (!/^[\d.,]+$/.test(text)) return null

  let normalized: string
  if (text.includes(',')) {
    // Vírgula é o decimal; pontos são separador de milhar.
    if (text.indexOf(',') !== text.lastIndexOf(',')) return null
    normalized = text.replace(/\./g, '').replace(',', '.')
  } else {
    const dots = text.split('.').length - 1
    const decimals = text.length - text.lastIndexOf('.') - 1
    // "45.9" e "1234.56" usam ponto como decimal; "1.234" e "1.234.567" como milhar.
    normalized = dots === 1 && decimals <= 2 ? text : text.replace(/\./g, '')
  }
  if (normalized.startsWith('.')) normalized = `0${normalized}`
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null

  const value = Number(normalized)
  return value > 0 && value <= MAX_AMOUNT ? value : null
}

const inputFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

/** 1234.5 → "1.234,50", pra preencher o campo de valor ao editar. */
export function formatAmountInput(value: number): string {
  return inputFormatter.format(value)
}

/** Dígitos que cabem no campo de valor: 12 de reais + 2 de centavos (numeric(14,2)). */
const MAX_INPUT_DIGITS = 14

/**
 * Máscara do campo de valor: a pessoa digita só os números e os dois últimos viram centavos,
 * como nos apps de banco ("4590" → "45,90", "5" → "0,05"). Qualquer outro caractere é
 * ignorado; sem dígito (ou só zeros) o campo fica vazio, mostrando o "0,00" de exemplo.
 */
export function maskAmountInput(text: string): string {
  const digits = text.replace(/\D/g, '').replace(/^0+/, '').slice(0, MAX_INPUT_DIGITS)
  if (!digits) return ''
  const padded = digits.padStart(3, '0')
  const reais = padded.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${reais},${padded.slice(-2)}`
}

/** Converte reais em centavos inteiros, pra somar sem erro de arredondamento. */
export function toCents(value: number): number {
  return Math.round(value * 100)
}
