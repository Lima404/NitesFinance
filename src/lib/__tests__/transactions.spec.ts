import { describe, expect, it } from 'vitest'

import {
  formatBalance,
  formatSignedAmount,
  groupByDay,
  monthTotals,
  type Transaction,
} from '../transactions'

function tx(partial: Partial<Transaction>): Transaction {
  return {
    id: crypto.randomUUID(),
    kind: 'expense',
    amount: 10,
    occurred_on: '2026-12-09',
    description: 'Teste',
    notes: null,
    category_id: null,
    account_id: null,
    recurring_id: null,
    source: 'manual',
    ...partial,
  }
}

describe('monthTotals', () => {
  it('soma receitas e despesas e deixa transferência de fora', () => {
    const totals = monthTotals([
      tx({ kind: 'income', amount: 3400 }),
      tx({ kind: 'expense', amount: 412.35 }),
      tx({ kind: 'expense', amount: 0.1 }),
      tx({ kind: 'expense', amount: 0.2 }),
      tx({ kind: 'transfer', amount: 1500 }),
    ])
    expect(totals).toEqual({ income: 3400, expense: 412.65, balance: 2987.35 })
  })
})

describe('groupByDay', () => {
  it('agrupa dias seguidos mantendo a ordem', () => {
    const groups = groupByDay([
      tx({ occurred_on: '2026-12-09' }),
      tx({ occurred_on: '2026-12-09' }),
      tx({ occurred_on: '2026-12-07' }),
    ])
    expect(groups.map((group) => [group.date, group.items.length])).toEqual([
      ['2026-12-09', 2],
      ['2026-12-07', 1],
    ])
  })
})

describe('formatação com sinal', () => {
  it('mostra + pra receita e − pra despesa', () => {
    expect(formatSignedAmount('income', 3400)).toBe('+R$ 3.400,00')
    expect(formatSignedAmount('expense', 412.35)).toBe('−R$ 412,35')
    expect(formatSignedAmount('transfer', 50)).toBe('R$ 50,00')
  })

  it('mostra saldo negativo com sinal', () => {
    expect(formatBalance(-120)).toBe('−R$ 120,00')
    expect(formatBalance(0)).toBe('R$ 0,00')
  })
})
