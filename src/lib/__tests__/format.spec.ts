import { describe, expect, it } from 'vitest'

import { formatCurrency, formatDate, formatTimestampDate } from '../format'

describe('formatCurrency', () => {
  it('formata em reais no padrão brasileiro', () => {
    expect(formatCurrency(1240.5)).toBe('R$\u00a01.240,50')
    expect(formatCurrency(0)).toBe('R$\u00a00,00')
  })
})

describe('formatDate', () => {
  it('converte data ISO para dd/mm/aaaa sem deslocar o dia', () => {
    expect(formatDate('2026-12-05')).toBe('05/12/2026')
    expect(formatDate('2026-01-01T00:00:00Z')).toBe('01/01/2026')
  })

  it('devolve o texto original quando não reconhece o formato', () => {
    expect(formatDate('05/12/2026')).toBe('05/12/2026')
  })
})

describe('formatTimestampDate', () => {
  it('mostra o dia no horário de Brasília', () => {
    // 01:30 UTC do dia 10 ainda é noite do dia 09 em Brasília
    expect(formatTimestampDate('2026-12-10T01:30:00Z')).toBe('09/12/2026')
    expect(formatTimestampDate('2026-12-09T15:00:00.123456+00:00')).toBe('09/12/2026')
  })

  it('devolve o texto original quando não é uma data', () => {
    expect(formatTimestampDate('ontem')).toBe('ontem')
  })
})
