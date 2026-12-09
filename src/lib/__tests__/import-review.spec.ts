import { describe, expect, it } from 'vitest'

import {
  buildReviewItems,
  markDuplicates,
  selectionTotals,
  type BuildOptions,
} from '../import/review'
import { looksLikeTransfer, suggestCategoryName } from '../import/rules'
import type { ParsedRow } from '../import/types'

const CATEGORY_IDS: Record<string, string> = {
  'expense:Supermercado': 'c-mercado',
  'expense:Transporte': 'c-transporte',
  'expense:Alimentação fora': 'c-fora',
  'income:Salário': 'c-salario',
}

function options(partial: Partial<BuildOptions> = {}): BuildOptions {
  return {
    invertSign: false,
    hints: new Map(),
    categoryIdByName: (name, kind) => CATEGORY_IDS[`${kind}:${name}`] ?? null,
    ...partial,
  }
}

function row(partial: Partial<ParsedRow>): ParsedRow {
  return { date: '2026-12-05', amount: -10, description: 'Teste', externalId: null, ...partial }
}

describe('regras de sugestão', () => {
  it('sugere categoria pela descrição', () => {
    expect(suggestCategoryName('IFOOD *RESTAURANTE EXEMPLO', 'expense')).toBe('Alimentação fora')
    expect(suggestCategoryName('Uber *Trip', 'expense')).toBe('Transporte')
    expect(suggestCategoryName('UBER EATS', 'expense')).toBe('Alimentação fora')
    expect(suggestCategoryName('Supermercado Exemplo', 'expense')).toBe('Supermercado')
    expect(suggestCategoryName('Pagamento IPVA 2027', 'expense')).toBe('Imposto')
    expect(suggestCategoryName('IOF compra internacional', 'expense')).toBe('Imposto')
    expect(suggestCategoryName('Boleto IPTU parcela 3', 'expense')).toBe('Imposto')
    expect(suggestCategoryName('Aluguel dezembro', 'expense')).toBe('Moradia')
    expect(suggestCategoryName('Mercado Livre', 'expense')).toBe('Compras')
    expect(suggestCategoryName('MERCADO PAGO *LOJA', 'expense')).toBeNull()
    expect(suggestCategoryName('apple.com/bill', 'expense')).toBe('Assinaturas')
    expect(suggestCategoryName('Barbearia Exemplo', 'expense')).toBeNull()
    expect(suggestCategoryName('Crédito de salário', 'income')).toBe('Salário')
  })

  it('reconhece transferências entre contas da casa', () => {
    expect(looksLikeTransfer('Pagamento de fatura')).toBe(true)
    expect(looksLikeTransfer('Pagamento recebido')).toBe(true)
    expect(looksLikeTransfer('Compra no débito - Padaria')).toBe(false)
  })
})

describe('buildReviewItems', () => {
  it('define tipo pelo sinal, transferência pela descrição e sugere categoria', () => {
    const items = buildReviewItems(
      [
        row({ amount: -152.3, description: 'Supermercado Exemplo' }),
        row({ amount: 5000, description: 'Salario' }),
        row({ amount: -1200, description: 'Pagamento de fatura' }),
      ],
      options(),
    )
    expect(items.map((item) => [item.kind, item.amount, item.categoryId])).toEqual([
      ['expense', 152.3, 'c-mercado'],
      ['income', 5000, 'c-salario'],
      ['transfer', 1200, null],
    ])
    expect(items.every((item) => item.status === 'new' && item.include)).toBe(true)
  })

  it('inverte o sinal na fatura de cartão em CSV', () => {
    const items = buildReviewItems(
      [
        row({ amount: 23.45, description: 'Uber *Trip' }),
        row({ amount: -500, description: 'Pagamento recebido' }),
      ],
      options({ invertSign: true }),
    )
    expect(items.map((item) => item.kind)).toEqual(['expense', 'transfer'])
  })

  it('gera ids estáveis e diferentes pra linhas repetidas no mesmo dia', () => {
    const rows = [row({ description: 'Café' }), row({ description: 'Café' })]
    const first = buildReviewItems(rows, options())
    const again = buildReviewItems(rows, options())
    expect(first[0]!.externalId).not.toBe(first[1]!.externalId)
    expect(first.map((item) => item.externalId)).toEqual(again.map((item) => item.externalId))
    expect(buildReviewItems([row({ externalId: 'banco-1' })], options())[0]!.externalId).toBe(
      'banco-1',
    )
  })

  it('ignora linhas de saldo e marca linhas que não deu pra ler', () => {
    const items = buildReviewItems(
      [row({ description: 'SALDO DO DIA' }), row({ date: null }), row({ amount: null })],
      options(),
    )
    expect(items.map((item) => [item.status, item.include])).toEqual([
      ['ignored', false],
      ['invalid', false],
      ['invalid', false],
    ])
  })

  it('usa o que a casa já escolheu antes pra mesma descrição', () => {
    const hints = new Map([
      ['padaria exemplo', { categoryId: 'c-fora', kind: 'expense' as const }],
      ['transferencia para poupanca', { categoryId: null, kind: 'transfer' as const }],
    ])
    const items = buildReviewItems(
      [
        row({ description: 'PADARIA EXEMPLO 1234' }),
        row({ amount: -300, description: 'Transferência para poupança' }),
      ],
      options({ hints }),
    )
    expect(items.map((item) => [item.kind, item.categoryId])).toEqual([
      ['expense', 'c-fora'],
      ['transfer', null],
    ])
  })
})

describe('markDuplicates', () => {
  it('separa o que já foi importado e o que parece lançamento manual', () => {
    const items = buildReviewItems(
      [
        row({ externalId: 'ja-importada', amount: -50 }),
        row({ externalId: 'nova-1', amount: -80, date: '2026-12-06' }),
        row({ externalId: 'nova-2', amount: -99.9, date: '2026-12-07' }),
      ],
      options(),
    )
    const marked = markDuplicates(
      items,
      [
        {
          occurred_on: '2026-12-05',
          amount: 50,
          account_id: 'conta-1',
          external_id: 'ja-importada',
        },
        { occurred_on: '2026-12-06', amount: 80, account_id: null, external_id: null },
      ],
      'conta-1',
    )
    expect(marked.map((item) => [item.status, item.include])).toEqual([
      ['imported', false],
      ['similar', false],
      ['new', true],
    ])
    expect(selectionTotals(marked)).toEqual({ count: 1, income: 0, expense: 99.9, transfer: 0 })
  })

  it('mantém o que a pessoa desmarcou quando o status não muda', () => {
    const [item] = buildReviewItems([row({ externalId: 'x' })], options())
    const unchecked = [{ ...item!, include: false }]
    expect(markDuplicates(unchecked, [], 'conta-2')[0]!.include).toBe(false)
  })
})
