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
  store: ShoppingStore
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
  store: ShoppingStore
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

/** Onde o item vai ser comprado. */
export const SHOPPING_STORES = ['supermercado', 'mega_kilao', 'feira', 'vo'] as const
export type ShoppingStore = (typeof SHOPPING_STORES)[number]

export const DEFAULT_STORE: ShoppingStore = 'supermercado'

export const STORE_LABELS: Record<ShoppingStore, string> = {
  supermercado: 'Supermercado',
  mega_kilao: 'Mega Kilão',
  feira: 'Feira',
  vo: 'Vô',
}

export function isShoppingStore(value: unknown): value is ShoppingStore {
  return typeof value === 'string' && (SHOPPING_STORES as readonly string[]).includes(value)
}

export function isShoppingUnit(value: unknown): value is ShoppingUnit {
  return typeof value === 'string' && (SHOPPING_UNITS as readonly string[]).includes(value)
}

const quantityFormat = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 })

/** Maior quantidade que o banco guarda (numeric(10,3)). */
const MAX_QUANTITY = 9_999_999.999

/** Arredonda pras 3 casas que o banco guarda. */
function roundQuantity(value: number): number {
  return Math.round(value * 1000) / 1000
}

/** "1,5" ou "2" → número (sem sinal, até 3 casas). */
function parseDecimal(text: string): number | null {
  if (!/^\d{1,7}([.,]\d{1,3})?$/.test(text)) return null
  return Number(text.replace(',', '.'))
}

/**
 * Quantidade digitada → número. Aceita "2", "1,5", "0.5", fração ("1/4", "1 1/2") e
 * porcentagem de uma unidade ("25%" = 0,25). null se não for maior que zero ou passar do limite.
 */
export function parseQuantity(text: string): number | null {
  const clean = text.trim().replace(/\s+/g, ' ')
  let value: number | null = null

  const percent = /^(\d{1,5}(?:[.,]\d{1,3})?) ?%$/.exec(clean)
  const fraction = /^(?:(\d{1,7}) )?(\d{1,4}) ?\/ ?(\d{1,4})$/.exec(clean)
  if (percent) {
    const number = parseDecimal(percent[1]!)
    value = number === null ? null : number / 100
  } else if (fraction) {
    const whole = Number(fraction[1] ?? 0)
    const denominator = Number(fraction[3])
    value = denominator > 0 ? whole + Number(fraction[2]) / denominator : null
  } else {
    value = parseDecimal(clean.replace(/ /g, ''))
  }

  if (value === null || !Number.isFinite(value)) return null
  const rounded = roundQuantity(value)
  return rounded > 0 && rounded <= MAX_QUANTITY ? rounded : null
}

/** Frações comuns, pra mostrar "1/4 kg" em vez de "0,25 kg". */
const FRACTIONS: [number, string][] = [
  [0.25, '1/4'],
  [0.333, '1/3'],
  [0.5, '1/2'],
  [0.667, '2/3'],
  [0.75, '3/4'],
]

/**
 * 2 → "2", 1,5 → "1,5", 0,25 → "1/4", 1,333 → "1 1/3". Abaixo de 1 usa fração quando é uma das
 * comuns; acima de 1 só pra terço (que em decimal fica feio).
 */
function quantityText(value: number): string {
  const whole = Math.floor(value)
  const part = roundQuantity(value - whole)
  const fraction = FRACTIONS.find(([amount]) => amount === part)?.[1]
  if (fraction && (whole === 0 || fraction.endsWith('/3'))) {
    return whole === 0 ? fraction : `${quantityFormat.format(whole)} ${fraction}`
  }
  return quantityFormat.format(value)
}

/** Pra preencher o campo de quantidade: 2 → "2", 1.5 → "1,5", 0.25 → "1/4". */
export function formatQuantityInput(value: number): string {
  return quantityText(value).replace(/\./g, '')
}

/** "2 un", "1,5 kg", "1 L". */
export function formatQuantity(quantity: number, unit: ShoppingUnit): string {
  return `${quantityText(quantity)} ${UNIT_SHORT[unit]}`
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
  store: ShoppingStore
}

/** Confere o que foi digitado. Devolve os erros (texto vazio = ok) e o item pronto pra gravar. */
export function validateItemDraft(draft: ItemDraft): {
  errors: { name: string; quantity: string }
  value: {
    name: string
    quantity: number
    unit: ShoppingUnit
    category: string
    store: ShoppingStore
  } | null
} {
  const name = toItemName(draft.name.trim().replace(/\s+/g, ' '))
  const quantity = parseQuantity(draft.quantity)
  const errors = {
    name: name ? '' : 'Escreva o nome do item.',
    quantity: quantity === null ? 'Use um número maior que zero, como 2, 1,5, 1/4 ou 25%.' : '',
  }
  if (!name || quantity === null) return { errors, value: null }
  return {
    errors,
    value: {
      name: name.slice(0, 80),
      quantity,
      unit: draft.unit,
      category: draft.category || DEFAULT_CATEGORY,
      store: draft.store,
    },
  }
}

export interface StoreCount {
  store: ShoppingStore
  count: number
}

/** Lugares que têm itens, na ordem fixa (Supermercado, Mega Kilão, Feira, Vô), com quantos. */
export function countByStore(items: ShoppingItem[]): StoreCount[] {
  return SHOPPING_STORES.map((store) => ({
    store,
    count: items.filter((item) => item.store === store).length,
  })).filter((entry) => entry.count > 0)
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
