import { describe, expect, it } from 'vitest'

import {
  entryStatus,
  entryValue,
  isOverdue,
  sortEntries,
  summarizeBudget,
  validateBudgetDraft,
  type BudgetDraft,
  type BudgetEntry,
} from '../budget'

function entry(partial: Partial<BudgetEntry> & { description: string }): BudgetEntry {
  return {
    id: partial.description,
    month: '2026-12',
    kind: 'expense',
    amount: 100,
    paidAmount: null,
    dueDay: null,
    categoryId: null,
    paid: false,
    paidAt: null,
    createdAt: '2026-12-01T12:00:00Z',
    ...partial,
  }
}

describe('entryValue', () => {
  it('usa o valor real só quando está pago', () => {
    expect(entryValue(entry({ description: 'Luz', amount: 200, paidAmount: 230, paid: true }))).toBe(230)
    expect(entryValue(entry({ description: 'Luz', amount: 200, paid: true }))).toBe(200)
    expect(entryValue(entry({ description: 'Luz', amount: 200, paidAmount: 230 }))).toBe(200)
  })
})

describe('summarizeBudget', () => {
  it('soma entradas, saídas e a sobra sem erro de centavos', () => {
    const summary = summarizeBudget([
      entry({ description: 'Salário A', kind: 'income', amount: 3000.1, paid: true }),
      entry({ description: 'Salário B', kind: 'income', amount: 2500.2 }),
      entry({ description: 'Aluguel', amount: 1500.1, paid: true }),
      entry({ description: 'Luz', amount: 200, paidAmount: 230.15, paid: true }),
      entry({ description: 'Mercado', amount: 1200.2 }),
    ])
    expect(summary.income).toEqual({ total: 5500.3, done: 3000.1, open: 2500.2, planned: 5500.3 })
    expect(summary.expense).toEqual({ total: 2930.45, done: 1730.25, open: 1200.2, planned: 2900.3 })
    expect(summary.balance).toBe(2569.85)
    expect(summary.plannedBalance).toBe(2600)
  })

  it('mês vazio zera tudo', () => {
    const summary = summarizeBudget([])
    expect(summary.balance).toBe(0)
    expect(summary.expense.total).toBe(0)
  })

  it('sobra negativa quando sai mais do que entra', () => {
    const summary = summarizeBudget([
      entry({ description: 'Salário', kind: 'income', amount: 1000 }),
      entry({ description: 'Aluguel', amount: 1300 }),
    ])
    expect(summary.balance).toBe(-300)
  })
})

describe('sortEntries', () => {
  it('em aberto pelo vencimento, sem dia no fim, pagos por último', () => {
    const sorted = sortEntries([
      entry({ description: 'Pago', dueDay: 1, paid: true }),
      entry({ description: 'Sem dia' }),
      entry({ description: 'Dia 20', dueDay: 20 }),
      entry({ description: 'Dia 5', dueDay: 5 }),
    ])
    expect(sorted.map((e) => e.description)).toEqual(['Dia 5', 'Dia 20', 'Sem dia', 'Pago'])
  })
})

describe('entryStatus e isOverdue', () => {
  const today = '2026-12-10'

  it('mostra o vencimento conforme o dia de hoje', () => {
    expect(entryStatus(entry({ description: 'A', dueDay: 15 }), today)).toBe('Vence dia 15')
    expect(entryStatus(entry({ description: 'A', dueDay: 10 }), today)).toBe('Vence hoje')
    expect(entryStatus(entry({ description: 'A', dueDay: 5 }), today)).toBe('Venceu dia 5')
    expect(entryStatus(entry({ description: 'A' }), today)).toBe('Sem dia certo')
    expect(entryStatus(entry({ description: 'A', dueDay: 5, month: '2027-01' }), today)).toBe(
      'Vence dia 5',
    )
    expect(entryStatus(entry({ description: 'A', dueDay: 25, month: '2026-11' }), today)).toBe(
      'Venceu dia 25',
    )
  })

  it('entradas falam em entrar', () => {
    const income = { description: 'Salário', kind: 'income' as const }
    expect(entryStatus(entry({ ...income, dueDay: 15 }), today)).toBe('Entra dia 15')
    expect(entryStatus(entry({ ...income, dueDay: 5 }), today)).toBe('Era pra entrar dia 5')
  })

  it('pago mostra o dia em que foi marcado (horário de Brasília)', () => {
    const paid = { description: 'A', paid: true, paidAt: '2026-12-04T02:00:00Z' }
    expect(entryStatus(entry(paid), today)).toBe('Pago dia 3')
    expect(entryStatus(entry({ ...paid, kind: 'income' }), today)).toBe('Recebido dia 3')
    expect(entryStatus(entry({ ...paid, paidAt: '2026-11-28T15:00:00Z' }), today)).toBe(
      'Pago em 28/11',
    )
  })

  it('atrasada só despesa em aberto com dia que já passou', () => {
    expect(isOverdue(entry({ description: 'A', dueDay: 5 }), today)).toBe(true)
    expect(isOverdue(entry({ description: 'A', dueDay: 10 }), today)).toBe(false)
    expect(isOverdue(entry({ description: 'A', dueDay: 5, paid: true }), today)).toBe(false)
    expect(isOverdue(entry({ description: 'A', dueDay: 5, kind: 'income' }), today)).toBe(false)
    expect(isOverdue(entry({ description: 'A', dueDay: 28, month: '2026-11' }), today)).toBe(true)
    expect(isOverdue(entry({ description: 'A' }), today)).toBe(false)
  })
})

describe('validateBudgetDraft', () => {
  const base: BudgetDraft = {
    kind: 'expense',
    description: '  Conta   de luz ',
    amount: '200,00',
    dueDay: '10',
    categoryId: '',
    paid: false,
    paidAmount: '',
  }

  it('limpa os campos e monta a linha', () => {
    expect(validateBudgetDraft(base).value).toEqual({
      kind: 'expense',
      description: 'Conta de luz',
      amount: 200,
      dueDay: 10,
      categoryId: null,
      paid: false,
      paidAmount: null,
    })
  })

  it('dia em branco é opcional; fora de 1 a 31 dá erro', () => {
    expect(validateBudgetDraft({ ...base, dueDay: '' }).value?.dueDay).toBeNull()
    expect(validateBudgetDraft({ ...base, dueDay: '32' }).errors.dueDay).not.toBe('')
    expect(validateBudgetDraft({ ...base, dueDay: '0' }).errors.dueDay).not.toBe('')
    expect(validateBudgetDraft({ ...base, dueDay: 'x' }).value).toBeNull()
  })

  it('pede descrição e valor', () => {
    const result = validateBudgetDraft({ ...base, description: ' ', amount: '' })
    expect(result.value).toBeNull()
    expect(result.errors.description).not.toBe('')
    expect(result.errors.amount).not.toBe('')
  })

  it('guarda o valor real só quando está pago e é diferente do previsto', () => {
    expect(validateBudgetDraft({ ...base, paid: true, paidAmount: '230,15' }).value?.paidAmount).toBe(
      230.15,
    )
    expect(validateBudgetDraft({ ...base, paid: true, paidAmount: '200,00' }).value?.paidAmount).toBeNull()
    expect(validateBudgetDraft({ ...base, paid: false, paidAmount: '230,15' }).value?.paidAmount).toBeNull()
    expect(validateBudgetDraft({ ...base, paid: true, paidAmount: 'abc' }).errors.paidAmount).not.toBe('')
  })
})
