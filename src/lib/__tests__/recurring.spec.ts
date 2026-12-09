import { describe, expect, it } from 'vitest'

import { buildReviewItems } from '../import/review'
import {
  buildRecurringIndex,
  findRecurring,
  summarizeRecurring,
  type Recurring,
} from '../recurring'

function rule(partial: Partial<Recurring>): Recurring {
  return {
    id: crypto.randomUUID(),
    description: 'Teste',
    kind: 'expense',
    amount: 10,
    dayOfMonth: 5,
    categoryId: null,
    active: true,
    ...partial,
  }
}

describe('buildRecurringIndex / findRecurring', () => {
  const aluguel = rule({ id: 'aluguel', description: 'Aluguel', amount: 1200 })
  const netflix = rule({ id: 'netflix', description: 'Netflix', amount: 55.9 })
  const salario = rule({ id: 'salario', description: 'Salário', kind: 'income', amount: 3500 })
  const index = buildRecurringIndex(
    [aluguel, netflix, salario],
    [{ description: 'NETFLIX.COM', kind: 'expense', recurringId: 'netflix' }],
  )

  it('acha pela descrição, sem ligar pra maiúscula, acento, número e pontuação', () => {
    expect(findRecurring(index, 'expense', 'aluguel')).toBe('aluguel')
    expect(findRecurring(index, 'expense', 'ALUGUEL 12/2026')).toBe('aluguel')
    expect(findRecurring(index, 'income', 'Salario')).toBe('salario')
  })

  it('acha também pela descrição de uma movimentação já ligada', () => {
    expect(findRecurring(index, 'expense', 'Netflix.com')).toBe('netflix')
  })

  it('o tipo precisa bater, e transferência nunca repete', () => {
    expect(findRecurring(index, 'income', 'Aluguel')).toBeNull()
    expect(findRecurring(index, 'transfer', 'Aluguel')).toBeNull()
    expect(findRecurring(index, 'expense', 'Padaria')).toBeNull()
    expect(findRecurring(index, 'expense', '123')).toBeNull()
  })

  it('prefere a recorrente ativa quando há outra parada com o mesmo nome', () => {
    const parada = rule({ id: 'velha', description: 'Internet', active: false })
    const ativa = rule({ id: 'nova', description: 'Internet' })
    const both = buildRecurringIndex([parada, ativa], [
      { description: 'Internet', kind: 'expense', recurringId: 'velha' },
    ])
    expect(findRecurring(both, 'expense', 'Internet')).toBe('nova')
  })
})

describe('summarizeRecurring', () => {
  it('soma só despesas ativas e separa o que já foi lançado no mês', () => {
    const rules = [
      rule({ id: 'a', amount: 1200 }),
      rule({ id: 'b', amount: 55.9 }),
      rule({ id: 'c', amount: 0.1 }),
      rule({ id: 'd', amount: 99, active: false }),
      rule({ id: 'e', amount: 3500, kind: 'income' }),
    ]
    expect(summarizeRecurring(rules, new Set(['a', 'd', 'e']))).toEqual({
      monthly: 1256,
      launched: 1200,
      pending: 56,
    })
  })
})

describe('buildReviewItems com recorrentes', () => {
  it('marca "Repete todo mês" nas linhas que já têm recorrente', () => {
    const items = buildReviewItems(
      [
        { date: '2026-12-10', description: 'NETFLIX.COM', amount: -55.9, externalId: 'n1' },
        { date: '2026-12-11', description: 'Padaria', amount: -12, externalId: 'p1' },
      ],
      {
        invertSign: false,
        hints: new Map(),
        categoryIdByName: () => null,
        findRecurring: (kind, description) =>
          kind === 'expense' && description.toLowerCase().includes('netflix') ? 'netflix' : null,
      },
    )
    expect(items.map((item) => [item.recurring, item.recurringId])).toEqual([
      [true, 'netflix'],
      [false, null],
    ])
  })
})
