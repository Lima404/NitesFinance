import { describe, expect, it } from 'vitest'

import { categoryNameError, cleanCategoryName } from '../categories'

const existing = [
  { id: 'c1', name: 'Saúde', kind: 'expense' as const },
  { id: 'c2', name: 'Mercado', kind: 'expense' as const },
  { id: 'c3', name: 'Salário', kind: 'income' as const },
]

describe('cleanCategoryName', () => {
  it('tira espaços repetidos e das pontas', () => {
    expect(cleanCategoryName('  Contas   da casa ')).toBe('Contas da casa')
  })
})

describe('categoryNameError', () => {
  it('aceita nome novo', () => {
    expect(categoryNameError('Pets', 'expense', existing)).toBe('')
  })

  it('recusa vazio e longo demais', () => {
    expect(categoryNameError('   ', 'expense', existing)).not.toBe('')
    expect(categoryNameError('x'.repeat(41), 'expense', existing)).not.toBe('')
  })

  it('recusa repetido no mesmo tipo, sem diferenciar maiúscula nem acento', () => {
    expect(categoryNameError('mercado', 'expense', existing)).toBe('Já existe a categoria Mercado.')
    expect(categoryNameError('Saude', 'expense', existing)).toBe('Já existe a categoria Saúde.')
  })

  it('o mesmo nome pode existir no outro tipo', () => {
    expect(categoryNameError('Mercado', 'income', existing)).toBe('')
  })

  it('renomear pra o próprio nome (mudando maiúsculas) é ok', () => {
    expect(categoryNameError('MERCADO', 'expense', existing, 'c2')).toBe('')
  })
})
