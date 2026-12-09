import type { LocationQuery, LocationQueryRaw } from 'vue-router'

import type { Transaction, TransactionKind } from './transactions'

/** Valor das opções "Sem categoria" e "Sem conta". */
export const NONE = 'nenhuma'
/** Valores da seção "Repetição". */
export const RECURRING = 'sim'
export const NOT_RECURRING = 'nao'

/**
 * Filtros da tela de Movimentações. Dentro de uma seção vale qualquer opção marcada
 * (Supermercado ou Lazer); entre seções, todas precisam bater (Despesa e Supermercado).
 */
export interface TransactionFilters {
  kinds: TransactionKind[]
  /** Ids de categoria, ou NONE pra "Sem categoria". */
  categories: string[]
  /** Ids de conta, ou NONE pra "Sem conta". */
  accounts: string[]
  sources: string[]
  /** RECURRING ("Repete todo mês") e/ou NOT_RECURRING. */
  recurring: string[]
}

export type FilterKey = keyof TransactionFilters

/** Nome de cada filtro na URL: ?tipo=expense&categoria=<id>,<id>. */
const QUERY_KEYS: Record<FilterKey, string> = {
  kinds: 'tipo',
  categories: 'categoria',
  accounts: 'conta',
  sources: 'origem',
  recurring: 'recorrente',
}

const KINDS: readonly string[] = ['expense', 'income', 'transfer'] satisfies TransactionKind[]

export function emptyFilters(): TransactionFilters {
  return { kinds: [], categories: [], accounts: [], sources: [], recurring: [] }
}

export function cloneFilters(filters: TransactionFilters): TransactionFilters {
  return {
    kinds: [...filters.kinds],
    categories: [...filters.categories],
    accounts: [...filters.accounts],
    sources: [...filters.sources],
    recurring: [...filters.recurring],
  }
}

/** Quantas seções têm alguma opção marcada: o número do botão "Filtros (2)". */
export function countActiveFilters(filters: TransactionFilters): number {
  return (Object.keys(QUERY_KEYS) as FilterKey[]).filter((key) => filters[key].length > 0).length
}

export function matchesFilters(transaction: Transaction, filters: TransactionFilters): boolean {
  if (filters.kinds.length && !filters.kinds.includes(transaction.kind)) return false
  if (filters.categories.length) {
    // Transferência não tem categoria e não entra em "Sem categoria", que serve pra achar o que falta classificar.
    if (transaction.kind === 'transfer') return false
    if (!filters.categories.includes(transaction.category_id ?? NONE)) return false
  }
  if (filters.accounts.length && !filters.accounts.includes(transaction.account_id ?? NONE)) {
    return false
  }
  if (filters.sources.length && !filters.sources.includes(transaction.source)) return false
  if (filters.recurring.length) {
    const value = transaction.recurring_id ? RECURRING : NOT_RECURRING
    if (!filters.recurring.includes(value)) return false
  }
  return true
}

export function applyFilters(items: Transaction[], filters: TransactionFilters): Transaction[] {
  if (countActiveFilters(filters) === 0) return items
  return items.filter((transaction) => matchesFilters(transaction, filters))
}

function readList(value: LocationQuery[string] | undefined): string[] {
  const raw = Array.isArray(value) ? value.join(',') : (value ?? '')
  return [...new Set(raw.split(',').map((item) => item.trim()))].filter(Boolean)
}

/** Lê os filtros da URL. Valor desconhecido de tipo é ignorado. */
export function filtersFromQuery(query: LocationQuery): TransactionFilters {
  return {
    kinds: readList(query[QUERY_KEYS.kinds]).filter((value): value is TransactionKind =>
      KINDS.includes(value),
    ),
    categories: readList(query[QUERY_KEYS.categories]),
    accounts: readList(query[QUERY_KEYS.accounts]),
    sources: readList(query[QUERY_KEYS.sources]),
    recurring: readList(query[QUERY_KEYS.recurring]).filter(
      (value) => value === RECURRING || value === NOT_RECURRING,
    ),
  }
}

/** Parte da URL com os filtros; filtro vazio sai da URL. */
export function filtersToQuery(filters: TransactionFilters): LocationQueryRaw {
  const query: LocationQueryRaw = {}
  for (const key of Object.keys(QUERY_KEYS) as FilterKey[]) {
    query[QUERY_KEYS[key]] = filters[key].length ? filters[key].join(',') : undefined
  }
  return query
}
