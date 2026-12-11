/** Listas de compras do supermercado (Feira). */

export interface ShoppingList {
  id: string
  name: string
  createdAt: string
  /** Quantos itens a lista tem. */
  total: number
  /** Quantos já estão no carrinho. */
  checked: number
}

export interface ShoppingItem {
  id: string
  listId: string
  name: string
  category: string
  quantity: number
  unit: ShoppingUnit
  checked: boolean
  checkedAt: string | null
  createdAt: string
}

/** O que o app sabe de um item já comprado antes (pra sugerir seção e unidade). */
export interface KnownItem {
  name: string
  category: string
  unit: ShoppingUnit
  /** Quantidade da última vez que o item foi cadastrado. */
  quantity: number
}

/** Seções do mercado, na ordem em que costumam aparecer nos corredores. */
export const SHOPPING_CATEGORIES = [
  'Hortifrúti',
  'Açougue e peixaria',
  'Frios e laticínios',
  'Padaria',
  'Mercearia',
  'Bebidas',
  'Congelados',
  'Limpeza',
  'Higiene e beleza',
  'Casa e utilidades',
  'Pet',
  'Outros',
] as const

export const DEFAULT_CATEGORY = 'Outros'

export const SHOPPING_UNITS = ['un', 'kg', 'g', 'l', 'ml', 'pct', 'cx', 'dz'] as const
export type ShoppingUnit = (typeof SHOPPING_UNITS)[number]

export const UNIT_LABELS: Record<ShoppingUnit, string> = {
  un: 'unidade',
  kg: 'kg',
  g: 'g',
  l: 'litro',
  ml: 'ml',
  pct: 'pacote',
  cx: 'caixa',
  dz: 'dúzia',
}

const UNIT_SHORT: Record<ShoppingUnit, string> = {
  un: 'un',
  kg: 'kg',
  g: 'g',
  l: 'L',
  ml: 'ml',
  pct: 'pct',
  cx: 'cx',
  dz: 'dz',
}

export function isShoppingUnit(value: unknown): value is ShoppingUnit {
  return typeof value === 'string' && (SHOPPING_UNITS as readonly string[]).includes(value)
}

const quantityFormat = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 })

/**
 * Quantidade digitada ("2", "1,5", "0.5") → número. null se não for um número maior que zero
 * (ou passar do limite do banco).
 */
export function parseQuantity(text: string): number | null {
  const clean = text.trim().replace(/\s/g, '')
  if (!/^\d{1,7}([.,]\d{1,3})?$/.test(clean)) return null
  const value = Number(clean.replace(',', '.'))
  return value > 0 ? value : null
}

/** 2 → "2", 1.5 → "1,5" (pra preencher o campo de quantidade). */
export function formatQuantityInput(value: number): string {
  return quantityFormat.format(value).replace(/\./g, '')
}

/** "2 un", "1,5 kg", "1 L". */
export function formatQuantity(quantity: number, unit: ShoppingUnit): string {
  return `${quantityFormat.format(quantity)} ${UNIT_SHORT[unit]}`
}

/** Nome do item como fica gravado: tudo em maiúsculas ("feijão" → "FEIJÃO"). */
export function toItemName(text: string): string {
  return text.toLocaleUpperCase('pt-BR')
}

/** Chave pra comparar nomes de itens ("Arroz " e "arroz" são o mesmo). */
export function itemKey(name: string): string {
  return name.trim().toLocaleLowerCase('pt-BR').replace(/\s+/g, ' ')
}

function categoryOrder(category: string): number {
  const index = (SHOPPING_CATEGORIES as readonly string[]).indexOf(category)
  return index === -1 ? SHOPPING_CATEGORIES.length : index
}

const collator = new Intl.Collator('pt-BR', { sensitivity: 'base' })

export interface CategoryGroup {
  category: string
  items: ShoppingItem[]
}

/** Itens a comprar agrupados por seção (na ordem dos corredores) e em ordem alfabética. */
export function groupByCategory(items: ShoppingItem[]): CategoryGroup[] {
  const groups = new Map<string, ShoppingItem[]>()
  for (const item of items) {
    const list = groups.get(item.category)
    if (list) list.push(item)
    else groups.set(item.category, [item])
  }
  return [...groups.entries()]
    .sort(([a], [b]) => categoryOrder(a) - categoryOrder(b) || collator.compare(a, b))
    .map(([category, list]) => ({
      category,
      items: list.sort((a, b) => collator.compare(a.name, b.name)),
    }))
}

/** Separa o que falta pegar do que já está no carrinho (o último colocado primeiro). */
export function splitByCart(items: ShoppingItem[]): {
  pending: ShoppingItem[]
  inCart: ShoppingItem[]
} {
  const pending: ShoppingItem[] = []
  const inCart: ShoppingItem[] = []
  for (const item of items) (item.checked ? inCart : pending).push(item)
  inCart.sort((a, b) => (b.checkedAt ?? '').localeCompare(a.checkedAt ?? ''))
  return { pending, inCart }
}

/** Nome sugerido pra lista nova: "Feira de dezembro". */
export function defaultListName(month: string): string {
  const monthIndex = Number(month.slice(5, 7)) - 1
  const name = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' }).format(
    new Date(Date.UTC(2000, monthIndex, 1)),
  )
  return `Feira de ${name}`
}

/** Índice nome → último jeito que o item foi cadastrado (a lista vem do mais recente). */
export function buildKnownItems(items: KnownItem[]): Map<string, KnownItem> {
  const index = new Map<string, KnownItem>()
  for (const item of items) {
    const key = itemKey(item.name)
    if (key && !index.has(key)) index.set(key, item)
  }
  return index
}

export interface ItemDraft {
  name: string
  quantity: string
  unit: ShoppingUnit
  category: string
}

/** Confere o que foi digitado. Devolve os erros (texto vazio = ok) e o item pronto pra gravar. */
export function validateItemDraft(draft: ItemDraft): {
  errors: { name: string; quantity: string }
  value: { name: string; quantity: number; unit: ShoppingUnit; category: string } | null
} {
  const name = toItemName(draft.name.trim().replace(/\s+/g, ' '))
  const quantity = parseQuantity(draft.quantity)
  const errors = {
    name: name ? '' : 'Escreva o nome do item.',
    quantity: quantity === null ? 'Use um número maior que zero, como 2 ou 1,5.' : '',
  }
  if (!name || quantity === null) return { errors, value: null }
  return {
    errors,
    value: { name: name.slice(0, 80), quantity, unit: draft.unit, category: draft.category || DEFAULT_CATEGORY },
  }
}

/** Texto pra busca: minúsculas e sem acento ("FEIJÃO" e "feijao" batem). */
function searchKey(text: string): string {
  return itemKey(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}

/**
 * Itens já usados que combinam com o que está sendo digitado: primeiro os que começam com o
 * texto, depois os que têm uma palavra começando com ele, depois os que o contêm.
 * `exclude` são nomes que não devem aparecer (ex: os que já estão na lista pra pegar).
 */
export function suggestItems(
  known: Iterable<KnownItem>,
  query: string,
  exclude: Iterable<string> = [],
  limit = 6,
): KnownItem[] {
  const q = searchKey(query)
  if (!q) return []
  const skip = new Set([...exclude].map(itemKey))
  const ranked: { item: KnownItem; rank: number }[] = []
  for (const item of known) {
    if (skip.has(itemKey(item.name))) continue
    const key = searchKey(item.name)
    const rank = key.startsWith(q) ? 0 : key.includes(` ${q}`) ? 1 : key.includes(q) ? 2 : -1
    if (rank !== -1) ranked.push({ item, rank })
  }
  return ranked
    .sort((a, b) => a.rank - b.rank || collator.compare(a.item.name, b.item.name))
    .slice(0, limit)
    .map((entry) => entry.item)
}
