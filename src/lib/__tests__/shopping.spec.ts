import { describe, expect, it } from 'vitest'

import {
  buildKnownItems,
  countByStore,
  defaultListName,
  formatQuantity,
  formatQuantityInput,
  groupByCategory,
  parseQuantity,
  splitByCart,
  suggestItems,
  toItemName,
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
    store: 'supermercado',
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

  it('aceita fração e porcentagem de uma unidade', () => {
    expect(parseQuantity('1/4')).toBe(0.25)
    expect(parseQuantity(' 3 / 4 ')).toBe(0.75)
    expect(parseQuantity('1 1/2')).toBe(1.5)
    expect(parseQuantity('1/3')).toBe(0.333)
    expect(parseQuantity('25%')).toBe(0.25)
    expect(parseQuantity('12,5 %')).toBe(0.125)
    expect(parseQuantity('150%')).toBe(1.5)
  })

  it('recusa fração e porcentagem que não dão um número maior que zero', () => {
    expect(parseQuantity('1/0')).toBeNull()
    expect(parseQuantity('0/4')).toBeNull()
    expect(parseQuantity('0%')).toBeNull()
    expect(parseQuantity('0,01%')).toBeNull()
    expect(parseQuantity('%')).toBeNull()
    expect(parseQuantity('1/')).toBeNull()
    expect(parseQuantity('1//4')).toBeNull()
    expect(parseQuantity('-1/4')).toBeNull()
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

  it('mostra frações comuns como fração', () => {
    expect(formatQuantity(0.25, 'kg')).toBe('1/4 kg')
    expect(formatQuantity(0.5, 'un')).toBe('1/2 un')
    expect(formatQuantity(0.333, 'un')).toBe('1/3 un')
    expect(formatQuantity(1.333, 'kg')).toBe('1 1/3 kg')
    expect(formatQuantity(1.25, 'kg')).toBe('1,25 kg')
    expect(formatQuantity(0.125, 'kg')).toBe('0,125 kg')
  })

  it('o que vai pro campo volta a ler o mesmo número', () => {
    for (const value of [0.25, 0.333, 0.5, 0.667, 0.75, 1.333, 1.5, 2, 0.125, 1200]) {
      expect(parseQuantity(formatQuantityInput(value))).toBe(value)
    }
  })
})

describe('countByStore', () => {
  it('conta os itens de cada lugar na ordem fixa e pula os vazios', () => {
    const items = [
      item({ name: 'A', store: 'vo' }),
      item({ name: 'B', store: 'supermercado' }),
      item({ name: 'C', store: 'vo' }),
    ]
    expect(countByStore(items)).toEqual([
      { store: 'supermercado', count: 1 },
      { store: 'vo', count: 2 },
    ])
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
      { name: 'Arroz', category: 'Mercearia', unit: 'kg', quantity: 5, store: 'feira' },
      { name: 'arroz ', category: 'Outros', unit: 'un', quantity: 1, store: 'vo' },
    ])
    expect(index.size).toBe(1)
    expect(index.get('arroz')).toEqual({ name: 'Arroz', category: 'Mercearia', unit: 'kg', quantity: 5, store: 'feira' })
  })
})

describe('validateItemDraft', () => {
  it('limpa o nome e converte a quantidade', () => {
    const result = validateItemDraft({ name: '  Leite   integral ', quantity: '6', unit: 'l', category: '', store: 'vo' })
    expect(result.value).toEqual({ name: 'LEITE INTEGRAL', quantity: 6, unit: 'l', category: 'Outros', store: 'vo' })
  })

  it('aponta nome vazio e quantidade inválida', () => {
    const result = validateItemDraft({ name: ' ', quantity: '0', unit: 'un', category: 'Padaria', store: 'supermercado' })
    expect(result.value).toBeNull()
    expect(result.errors.name).not.toBe('')
    expect(result.errors.quantity).not.toBe('')
  })
})

describe('toItemName', () => {
  it('passa tudo pra maiúsculas, com acento e cedilha', () => {
    expect(toItemName('feijão carioca')).toBe('FEIJÃO CARIOCA')
    expect(toItemName('maçã 1kg')).toBe('MAÇÃ 1KG')
  })
})

describe('suggestItems', () => {
  const known = [
    { name: 'MOLHO DE TOMATE', category: 'Mercearia', unit: 'cx' as const, quantity: 2, store: 'supermercado' as const },
    { name: 'TOMATE', category: 'Hortifrúti', unit: 'kg' as const, quantity: 1, store: 'supermercado' as const },
    { name: 'TOMATE CEREJA', category: 'Hortifrúti', unit: 'pct' as const, quantity: 1, store: 'supermercado' as const },
    { name: 'FEIJÃO', category: 'Mercearia', unit: 'kg' as const, quantity: 2, store: 'supermercado' as const },
    { name: 'BATATA', category: 'Hortifrúti', unit: 'kg' as const, quantity: 2, store: 'supermercado' as const },
  ]

  it('mostra primeiro o que começa com o texto, depois o que contém', () => {
    expect(suggestItems(known, 'tom').map((i) => i.name)).toEqual([
      'TOMATE',
      'TOMATE CEREJA',
      'MOLHO DE TOMATE',
    ])
  })

  it('ignora acentos e maiúsculas', () => {
    expect(suggestItems(known, 'FEIJAO').map((i) => i.name)).toEqual(['FEIJÃO'])
  })

  it('não sugere o que já está na lista nem com texto vazio', () => {
    expect(suggestItems(known, 'tomate', ['tomate']).map((i) => i.name)).toEqual([
      'TOMATE CEREJA',
      'MOLHO DE TOMATE',
    ])
    expect(suggestItems(known, '  ')).toEqual([])
  })

  it('respeita o limite', () => {
    expect(suggestItems(known, 'a', [], 2)).toHaveLength(2)
  })
})
