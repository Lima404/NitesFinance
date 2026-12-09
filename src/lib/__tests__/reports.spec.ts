import { describe, expect, it } from 'vitest'

import { compareWithPrevious, fillMonths, monthWindow, rankCategories } from '../reports'

describe('monthWindow', () => {
  it('volta os meses atravessando o ano', () => {
    expect(monthWindow('2027-02', 4)).toEqual(['2026-11', '2026-12', '2027-01', '2027-02'])
  })
})

describe('fillMonths', () => {
  it('completa com zero os meses sem movimentação', () => {
    const points = fillMonths(
      [{ month: '2026-12', income: 3500, expense: 1200.5 }],
      ['2026-11', '2026-12'],
    )
    expect(points).toEqual([
      { month: '2026-11', income: 0, expense: 0 },
      { month: '2026-12', income: 3500, expense: 1200.5 },
    ])
  })
})

describe('compareWithPrevious', () => {
  it('calcula diferença e variação em centavos', () => {
    const result = compareWithPrevious([
      { month: '2026-11', income: 3000, expense: 2000.1 },
      { month: '2026-12', income: 3000, expense: 1800.2 },
    ])
    expect(result?.previousMonth).toBe('2026-11')
    expect(result?.expense.diff).toBe(-199.9)
    expect(result?.expense.ratio).toBeCloseTo(-0.09995, 4)
    expect(result?.income).toEqual({ diff: 0, ratio: 0 })
  })

  it('sem movimentação no mês anterior, não compara', () => {
    expect(
      compareWithPrevious([
        { month: '2026-11', income: 0, expense: 0 },
        { month: '2026-12', income: 100, expense: 50 },
      ]),
    ).toBeNull()
  })

  it('variação fica nula quando o anterior era zero', () => {
    const result = compareWithPrevious([
      { month: '2026-11', income: 100, expense: 0 },
      { month: '2026-12', income: 100, expense: 50 },
    ])
    expect(result?.expense).toEqual({ diff: 50, ratio: null })
  })
})

describe('rankCategories', () => {
  const names: Record<string, string> = { a: 'Mercado', b: 'Moradia', c: 'Lazer', d: 'Saúde' }
  const nameOf = (id: string) => names[id] ?? null

  it('ordena da maior pra menor e calcula a parte de cada uma', () => {
    const slices = rankCategories(
      [
        { category_id: 'a', total: 300 },
        { category_id: null, total: 100 },
        { category_id: 'b', total: 600 },
      ],
      nameOf,
    )
    expect(slices.map((slice) => [slice.name, slice.total, slice.share])).toEqual([
      ['Moradia', 600, 0.6],
      ['Mercado', 300, 0.3],
      ['Sem categoria', 100, 0.1],
    ])
  })

  it('junta as menores em "Outras" passando do limite', () => {
    const slices = rankCategories(
      [
        { category_id: 'a', total: 40 },
        { category_id: 'b', total: 30 },
        { category_id: 'c', total: 20 },
        { category_id: 'd', total: 10 },
      ],
      nameOf,
      3,
    )
    expect(slices.map((slice) => [slice.id, slice.name, slice.total])).toEqual([
      ['a', 'Mercado', 40],
      ['b', 'Moradia', 30],
      ['outras', 'Outras 2 categorias', 30],
    ])
  })

  it('soma em centavos', () => {
    const slices = rankCategories(
      [
        { category_id: 'a', total: 0.1 },
        { category_id: 'b', total: 0.2 },
      ],
      nameOf,
    )
    expect(slices[0]?.share).toBeCloseTo(2 / 3)
    expect(slices.reduce((sum, slice) => sum + slice.share, 0)).toBe(1)
  })
})
