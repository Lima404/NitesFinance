import { describe, expect, it } from 'vitest'

import {
  linkHost,
  normalizeUrl,
  purchaseTotal,
  sortHomeItems,
  summarizePurchases,
  validateHomeDraft,
  type HomeDraft,
  type HomeItem,
} from '../home'

function item(partial: Partial<HomeItem> & { title: string }): HomeItem {
  return {
    id: partial.title,
    kind: 'purchase',
    price: 10,
    quantity: null,
    url: null,
    priority: 'medium',
    done: false,
    doneAt: null,
    createdAt: '2026-12-14T12:00:00Z',
    ...partial,
  }
}

function draft(partial: Partial<HomeDraft>): HomeDraft {
  return { kind: 'purchase', title: 'Varal', price: '89,90', quantity: '', url: '', priority: 'high', ...partial }
}

describe('purchaseTotal', () => {
  it('multiplica pela quantidade sem erro de centavos', () => {
    expect(purchaseTotal(item({ title: 'Copo', price: 0.1, quantity: 3 }))).toBe(0.3)
    expect(purchaseTotal(item({ title: 'Varal', price: 89.9 }))).toBe(89.9)
    expect(purchaseTotal(item({ title: 'Tomada', kind: 'task', price: null, priority: null }))).toBe(0)
  })
})

describe('summarizePurchases', () => {
  it('soma o que falta por prioridade e o que já foi comprado', () => {
    const summary = summarizePurchases([
      item({ title: 'Gela-água', price: 899.9, priority: 'high' }),
      item({ title: 'Fruteira', price: 45.5, quantity: 2, priority: 'low' }),
      item({ title: 'Varal', price: 89.9, priority: 'high', done: true }),
      item({ title: 'Tomada', kind: 'task', price: null, priority: null }),
    ])
    expect(summary).toEqual({
      open: 990.9,
      openCount: 2,
      bought: 89.9,
      byPriority: { high: 899.9, medium: 0, low: 91 },
    })
  })
})

describe('sortHomeItems', () => {
  it('pendentes por prioridade e ordem de entrada; feitos depois, o mais recente primeiro', () => {
    const sorted = sortHomeItems([
      item({ title: 'A', priority: 'low', createdAt: '2026-12-01T00:00:00Z' }),
      item({ title: 'B', done: true, doneAt: '2026-12-02T00:00:00Z' }),
      item({ title: 'C', priority: 'high', createdAt: '2026-12-03T00:00:00Z' }),
      item({ title: 'D', done: true, doneAt: '2026-12-05T00:00:00Z' }),
      item({ title: 'E', priority: 'high', createdAt: '2026-12-02T00:00:00Z' }),
    ])
    expect(sorted.map((i) => i.title)).toEqual(['E', 'C', 'A', 'D', 'B'])
  })
})

describe('normalizeUrl / linkHost', () => {
  it('completa o https e recusa o que não é site', () => {
    expect(normalizeUrl('mercadolivre.com.br/varal')).toBe('https://mercadolivre.com.br/varal')
    expect(normalizeUrl(' https://www.loja.com.br/a?b=1 ')).toBe('https://www.loja.com.br/a?b=1')
    expect(normalizeUrl('javascript:alert(1)')).toBeNull()
    expect(normalizeUrl('varal bonito')).toBeNull()
    expect(normalizeUrl('localhost')).toBeNull()
    expect(linkHost('https://www.mercadolivre.com.br/abc')).toBe('mercadolivre.com.br')
  })
})

describe('validateHomeDraft', () => {
  it('compra: valor e prioridade obrigatórios, o resto opcional', () => {
    const ok = validateHomeDraft(draft({}))
    expect(ok.value).toEqual({
      kind: 'purchase',
      title: 'Varal',
      price: 89.9,
      quantity: null,
      url: null,
      priority: 'high',
    })

    const missing = validateHomeDraft(draft({ price: '', priority: '' }))
    expect(missing.value).toBeNull()
    expect(missing.errors.price).not.toBe('')
    expect(missing.errors.priority).not.toBe('')
  })

  it('compra: confere quantidade e link', () => {
    const bad = validateHomeDraft(draft({ quantity: '0', url: 'não é link' }))
    expect(bad.value).toBeNull()
    expect(bad.errors.quantity).not.toBe('')
    expect(bad.errors.url).not.toBe('')

    const good = validateHomeDraft(draft({ quantity: '2', url: 'loja.com.br/x' }))
    expect(good.value?.quantity).toBe(2)
    expect(good.value?.url).toBe('https://loja.com.br/x')
  })

  it('tarefa: só precisa do nome e ignora os campos de compra', () => {
    const ok = validateHomeDraft(draft({ kind: 'task', title: '  Trocar   tomada ', price: '', priority: '' }))
    expect(ok.value).toEqual({
      kind: 'task',
      title: 'Trocar tomada',
      price: null,
      quantity: null,
      url: null,
      priority: null,
    })
    expect(validateHomeDraft(draft({ kind: 'task', title: ' ' })).value).toBeNull()
  })
})
