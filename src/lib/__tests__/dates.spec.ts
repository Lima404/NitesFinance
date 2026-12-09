import { describe, expect, it } from 'vitest'

import {
  currentMonth,
  formatDayHeading,
  formatMonth,
  isISODate,
  isMonth,
  monthRange,
  shiftMonth,
  todayISO,
} from '../dates'

describe('todayISO e currentMonth', () => {
  it('usam o horário de Brasília', () => {
    // 02:00 UTC do dia 1º de janeiro ainda é 31 de dezembro em Brasília
    const now = new Date('2027-01-01T02:00:00Z')
    expect(todayISO(now)).toBe('2026-12-31')
    expect(currentMonth(now)).toBe('2026-12')
  })
})

describe('meses', () => {
  it('valida o formato do mês', () => {
    expect(isMonth('2026-12')).toBe(true)
    expect(isMonth('2026-13')).toBe(false)
    expect(isMonth(undefined)).toBe(false)
  })

  it('anda pra frente e pra trás virando o ano', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
  })

  it('monta o intervalo do mês e o nome', () => {
    expect(monthRange('2026-12')).toEqual({ start: '2026-12-01', end: '2027-01-01' })
    expect(formatMonth('2026-03')).toBe('Março de 2026')
  })
})

describe('isISODate', () => {
  it('aceita só datas que existem', () => {
    expect(isISODate('2026-12-09')).toBe(true)
    expect(isISODate('2026-02-30')).toBe(false)
    expect(isISODate('09/12/2026')).toBe(false)
  })
})

describe('formatDayHeading', () => {
  it('mostra Hoje, Ontem ou o dia da semana', () => {
    expect(formatDayHeading('2026-12-09', '2026-12-09')).toBe('Hoje')
    expect(formatDayHeading('2026-12-08', '2026-12-09')).toBe('Ontem')
    expect(formatDayHeading('2026-12-07', '2026-12-09')).toBe('Segunda-feira, 7 de dezembro')
    expect(formatDayHeading('2026-12-31', '2027-01-01')).toBe('Ontem')
  })
})
