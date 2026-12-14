/**
 * Casa: tarefas de manutenção e coisas pra comprar pra casa. Sem ligação com as movimentações.
 */

import { MAX_AMOUNT, parseAmount, toCents } from '@/lib/money'

export type HomeKind = 'task' | 'purchase'

export const PRIORITIES = ['high', 'medium', 'low'] as const
export type Priority = (typeof PRIORITIES)[number]

export const PRIORITY_LABELS: Record<Priority, string> = {
  high: 'Alta',
  medium: 'Média',
  low: 'Baixa',
}

export function isPriority(value: unknown): value is Priority {
  return typeof value === 'string' && (PRIORITIES as readonly string[]).includes(value)
}

export interface HomeItem {
  id: string
  kind: HomeKind
  title: string
  /** Compras: valor de cada unidade. */
  price: number | null
  /** Compras: quantidade (null = 1). */
  quantity: number | null
  url: string | null
  priority: Priority | null
  done: boolean
  doneAt: string | null
  createdAt: string
}

/** Quanto a compra custa no total (valor × quantidade). */
export function purchaseTotal(item: HomeItem): number {
  if (item.price === null) return 0
  return (toCents(item.price) * (item.quantity ?? 1)) / 100
}

export interface PurchaseSummary {
  /** Soma do que falta comprar. */
  open: number
  openCount: number
  /** Soma do que falta comprar, por prioridade. */
  byPriority: Record<Priority, number>
  /** Soma do que já foi comprado. */
  bought: number
}

export function summarizePurchases(items: HomeItem[]): PurchaseSummary {
  const byPriority: Record<Priority, number> = { high: 0, medium: 0, low: 0 }
  let open = 0
  let openCount = 0
  let bought = 0
  for (const item of items) {
    if (item.kind !== 'purchase') continue
    const cents = toCents(purchaseTotal(item))
    if (item.done) {
      bought += cents
      continue
    }
    open += cents
    openCount += 1
    byPriority[item.priority ?? 'low'] += cents
  }
  return {
    open: open / 100,
    openCount,
    bought: bought / 100,
    byPriority: {
      high: byPriority.high / 100,
      medium: byPriority.medium / 100,
      low: byPriority.low / 100,
    },
  }
}

const PRIORITY_ORDER: Record<Priority, number> = { high: 0, medium: 1, low: 2 }

/**
 * Pendentes primeiro (compras pela prioridade, alta antes), na ordem em que entraram.
 * Feitos depois, o mais recente primeiro.
 */
export function sortHomeItems(items: HomeItem[]): HomeItem[] {
  return [...items].sort((a, b) => {
    if (a.done !== b.done) return Number(a.done) - Number(b.done)
    if (a.done) return (b.doneAt ?? '').localeCompare(a.doneAt ?? '')
    const priority =
      (a.priority ? PRIORITY_ORDER[a.priority] : 3) - (b.priority ? PRIORITY_ORDER[b.priority] : 3)
    return priority || a.createdAt.localeCompare(b.createdAt)
  })
}

/**
 * Lê o link digitado. Aceita com ou sem "https://" (ex: "mercadolivre.com.br/..."). Devolve o
 * endereço completo, ou null se não for um link de site.
 */
export function normalizeUrl(input: string): string | null {
  const text = input.trim()
  if (!text || /\s/.test(text)) return null
  const withScheme = /^https?:\/\//i.test(text) ? text : `https://${text}`
  try {
    const url = new URL(withScheme)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    if (!url.hostname.includes('.')) return null
    const href = url.href
    return href.length <= 2000 ? href : null
  } catch {
    return null
  }
}

/** "https://www.mercadolivre.com.br/abc" → "mercadolivre.com.br". */
export function linkHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

export interface HomeDraft {
  kind: HomeKind
  title: string
  price: string
  quantity: string
  url: string
  /** '' = ainda não escolheu. */
  priority: Priority | ''
}

export interface HomeInput {
  kind: HomeKind
  title: string
  price: number | null
  quantity: number | null
  url: string | null
  priority: Priority | null
}

export interface HomeDraftErrors {
  title: string
  price: string
  quantity: string
  url: string
  priority: string
}

/** Confere o formulário. Devolve os erros (texto vazio = ok) e o item pronto pra gravar. */
export function validateHomeDraft(draft: HomeDraft): {
  errors: HomeDraftErrors
  value: HomeInput | null
} {
  const title = draft.title.trim().replace(/\s+/g, ' ')
  const errors: HomeDraftErrors = { title: '', price: '', quantity: '', url: '', priority: '' }

  if (draft.kind === 'task') {
    errors.title = title ? '' : 'Escreva a tarefa (ex: Trocar a resistência do chuveiro).'
    if (errors.title) return { errors, value: null }
    return {
      errors,
      value: { kind: 'task', title: title.slice(0, 120), price: null, quantity: null, url: null, priority: null },
    }
  }

  const price = parseAmount(draft.price)
  const quantityText = draft.quantity.trim()
  const quantity = quantityText === '' ? null : /^\d{1,3}$/.test(quantityText) ? Number(quantityText) : NaN
  const urlText = draft.url.trim()
  const url = urlText === '' ? null : normalizeUrl(urlText)

  errors.title = title ? '' : 'Escreva o que vão comprar (ex: Varal).'
  errors.price = price === null ? 'Digite um valor maior que zero, como 89,90.' : ''
  errors.quantity =
    quantity === null || (Number.isInteger(quantity) && quantity >= 1 && quantity <= 999)
      ? ''
      : 'Use um número inteiro de 1 a 999, ou deixe em branco.'
  errors.url = urlText !== '' && url === null ? 'Cole o link do site (ex: https://loja.com.br/item).' : ''
  errors.priority = draft.priority ? '' : 'Escolha a prioridade.'

  if (Object.values(errors).some(Boolean) || price === null || !draft.priority) {
    return { errors, value: null }
  }
  return {
    errors,
    value: {
      kind: 'purchase',
      title: title.slice(0, 120),
      price: Math.min(price, MAX_AMOUNT),
      quantity,
      url,
      priority: draft.priority,
    },
  }
}
