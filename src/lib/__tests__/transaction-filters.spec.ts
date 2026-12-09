import { describe, expect, it } from 'vitest'

import {
  NONE,
  NOT_RECURRING,
  RECURRING,
  applyFilters,
  countActiveFilters,
  emptyFilters,
  filtersFromQuery,
  filtersToQuery,
  type TransactionFilters,
} from '../transactionFilters'
import type { Transaction } from '../transactions'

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

function filters(partial: Partial<TransactionFilters>): TransactionFilters {
  return { ...emptyFilters(), ...partial }
}

const mercado = tx({ description: 'Mercado', category_id: 'super', account_id: 'nubank', source: 'import' })
const cinema = tx({ description: 'Cinema', category_id: 'lazer', recurring_id: 'rec-1' })
const salario = tx({ description: 'Salário', kind: 'income', category_id: 'salario', account_id: 'nubank', source: 'import' })
const fatura = tx({ description: 'Pagamento de fatura', kind: 'transfer', account_id: 'nubank', source: 'import' })
const semCategoria = tx({ description: 'Pix', category_id: null })
const all = [mercado, cinema, salario, fatura, semCategoria]

const names = (items: Transaction[]) => items.map((item) => item.description)

describe('applyFilters', () => {
  it('sem filtro devolve tudo', () => {
    expect(applyFilters(all, emptyFilters())).toBe(all)
  })

  it('filtra por tipo', () => {
    expect(names(applyFilters(all, filters({ kinds: ['income', 'transfer'] })))).toEqual([
      'Salário',
      'Pagamento de fatura',
    ])
  })

  it('aceita qualquer categoria marcada e acha as sem categoria, sem trazer transferência', () => {
    expect(names(applyFilters(all, filters({ categories: ['super', 'lazer'] })))).toEqual([
      'Mercado',
      'Cinema',
    ])
    expect(names(applyFilters(all, filters({ categories: [NONE] })))).toEqual(['Pix'])
  })

  it('filtra por conta, incluindo as lançadas sem conta', () => {
    expect(names(applyFilters(all, filters({ accounts: [NONE] })))).toEqual(['Cinema', 'Pix'])
    expect(applyFilters(all, filters({ accounts: ['nubank'] }))).toHaveLength(3)
  })

  it('filtra por origem', () => {
    expect(names(applyFilters(all, filters({ sources: ['manual'] })))).toEqual(['Cinema', 'Pix'])
  })

  it('filtra pelo que repete todo mês', () => {
    expect(names(applyFilters(all, filters({ recurring: [RECURRING] })))).toEqual(['Cinema'])
    expect(applyFilters(all, filters({ recurring: [NOT_RECURRING] }))).toHaveLength(4)
  })

  it('exige que todas as seções batam', () => {
    const result = applyFilters(all, filters({ kinds: ['expense'], sources: ['import'] }))
    expect(names(result)).toEqual(['Mercado'])
  })
})

describe('countActiveFilters', () => {
  it('conta seções com algo marcado, não opções', () => {
    expect(countActiveFilters(emptyFilters())).toBe(0)
    expect(countActiveFilters(filters({ categories: ['a', 'b', 'c'], kinds: ['expense'] }))).toBe(2)
  })
})

describe('filtros na URL', () => {
  it('ida e volta', () => {
    const value = filters({ kinds: ['expense'], categories: ['a', NONE], sources: ['import'] })
    const query = filtersToQuery(value)
    expect(query).toEqual({
      tipo: 'expense',
      categoria: `a,${NONE}`,
      conta: undefined,
      origem: 'import',
      recorrente: undefined,
    })
    expect(filtersFromQuery(query as Record<string, string>)).toEqual(value)
  })

  it('ignora tipo desconhecido, repetição e vazio', () => {
    expect(
      filtersFromQuery({ tipo: 'expense,xyz,expense', categoria: ',a,,', recorrente: 'sim,talvez', mes: '2026-11' }),
    ).toEqual(filters({ kinds: ['expense'], categories: ['a'], recurring: [RECURRING] }))
    expect(filtersFromQuery({})).toEqual(emptyFilters())
  })
})
