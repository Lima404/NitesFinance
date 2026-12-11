import { describe, expect, it } from 'vitest'

import {
  buildKnownItems,
  defaultListName,
  formatQuantity,
  formatQuantityInput,
  groupByCategory,
  parseQuantity,
  splitByCart,
  validateItemDraft,
  type ShoppingItem,
} from '../shopping'

function item(partial: Partial<ShoppingItem> & { name: string }): ShoppingItem {
  return {
    id: partial.name,
    listId: 'l1',
    category: 'Outros',
    quantity: 1,
    unit: 'un',
    checked: false,
    checkedAt: null,
    createdAt: '2026-12-01T10:00:00Z',
    ...partial,
  }
}

describe('parseQuantity', () => {
  it('aceita inteiro, vírgula e ponto', () => {
    expect(parseQuantity('2')).toBe(2)
    expect(parseQuantity('1,5')).toBe(1.5)
    expect(parseQuantity(' 0.250 ')).toBe(0.25)
  })

  it('recusa vazio, zero, negativo e texto', () => {
    expect(parseQuantity('')).toBeNull()
    expect(parseQuantity('0')).toBeNull()
    expect(parseQuantity('0,0')).toBeNull()
    expect(parseQuantity('-1')).toBeNull()
    expect(parseQuantity('dois')).toBeNull()
    expect(parseQuantity('1,2345')).toBeNull()
    expect(parseQuantity('12345678')).toBeNull()
  })
})

describe('formatQuantity', () => {
  it('formata no padrão brasileiro com a unidade', () => {
    expect(formatQuantity(2, 'un')).toBe('2 un')
    expect(formatQuantity(1.5, 'kg')).toBe('1,5 kg')
    expect(formatQuantity(1, 'l')).toBe('1 L')
    expect(formatQuantityInput(1.5)).toBe('1,5')
    expect(formatQuantityInput(1200)).toBe('1200')
  })
})

describe('groupByCategory', () => {
  it('agrupa na ordem dos corredores e ordena os nomes', () => {
    const groups = groupByCategory([
      item({ name: 'Detergente', category: 'Limpeza' }),
      item({ name: 'Tomate', category: 'Hortifrúti' }),
      item({ name: 'Banana', category: 'Hortifrúti' }),
      item({ name: 'Pilha', category: 'Outros' }),
      item({ name: 'Vela', category: 'Seção nova' }),
    ])
    expect(groups.map((g) => g.category)).toEqual([
      'Hortifrúti',
      'Limpeza',
      'Outros',
      'Seção nova',
    ])
    expect(groups[0]!.items.map((i) => i.name)).toEqual(['Banana', 'Tomate'])
  })
})

describe('splitByCart', () => {
  it('separa o carrinho e põe o último marcado primeiro', () => {
    const { pending, inCart } = splitByCart([
      item({ name: 'Arroz' }),
      item({ name: 'Feijão', checked: true, checkedAt: '2026-12-10T10:00:00Z' }),
      item({ name: 'Leite', checked: true, checkedAt: '2026-12-10T10:05:00Z' }),
    ])
    expect(pending.map((i) => i.name)).toEqual(['Arroz'])
    expect(inCart.map((i) => i.name)).toEqual(['Leite', 'Feijão'])
  })
})

describe('defaultListName', () => {
  it('usa o nome do mês', () => {
    expect(defaultListName('2026-12')).toBe('Feira de dezembro')
    expect(defaultListName('2027-03')).toBe('Feira de março')
  })
})

describe('buildKnownItems', () => {
  it('fica com o cadastro mais recente de cada nome', () => {
    const index = buildKnownItems([
      { name: 'Arroz', category: 'Mercearia', unit: 'kg' },
      { name: 'arroz ', category: 'Outros', unit: 'un' },
    ])
    expect(index.size).toBe(1)
    expect(index.get('arroz')).toEqual({ name: 'Arroz', category: 'Mercearia', unit: 'kg' })
  })
})

describe('validateItemDraft', () => {
  it('limpa o nome e converte a quantidade', () => {
    const result = validateItemDraft({ name: '  Leite   integral ', quantity: '6', unit: 'l', category: '' })
    expect(result.value).toEqual({ name: 'Leite integral', quantity: 6, unit: 'l', category: 'Outros' })
  })

  it('aponta nome vazio e quantidade inválida', () => {
    const result = validateItemDraft({ name: ' ', quantity: '0', unit: 'un', category: 'Padaria' })
    expect(result.value).toBeNull()
    expect(result.errors.name).not.toBe('')
    expect(result.errors.quantity).not.toBe('')
  })
})
