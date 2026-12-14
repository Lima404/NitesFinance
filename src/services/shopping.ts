import type { RealtimeChannel } from '@supabase/supabase-js'

import {
  DEFAULT_CATEGORY,
  DEFAULT_STORE,
  isShoppingStore,
  isShoppingUnit,
  type KnownItem,
  type ShoppingItem,
  type ShoppingList,
  type ShoppingStore,
  type ShoppingUnit,
} from '@/lib/shopping'
import { supabase } from '@/lib/supabase'

const ITEM_COLUMNS = 'id, list_id, name, category, quantity, unit, store, checked, checked_at, created_at'

interface ItemRow {
  id: string
  list_id: string
  name: string
  category: string
  quantity: number
  unit: string
  store: string
  checked: boolean
  checked_at: string | null
  created_at: string
}

function toItem(row: ItemRow): ShoppingItem {
  return {
    id: row.id,
    listId: row.list_id,
    name: row.name,
    category: row.category,
    quantity: Number(row.quantity),
    unit: isShoppingUnit(row.unit) ? row.unit : 'un',
    store: isShoppingStore(row.store) ? row.store : DEFAULT_STORE,
    checked: row.checked,
    checkedAt: row.checked_at,
    createdAt: row.created_at,
  }
}

export interface ItemInput {
  name: string
  category: string
  quantity: number
  unit: ShoppingUnit
  store: ShoppingStore
}

/** Listas da casa, a mais nova primeiro, com quantos itens têm e quantos já estão no carrinho. */
export async function listShoppingLists(householdId: string): Promise<ShoppingList[]> {
  const { data, error } = await supabase
    .from('shopping_lists')
    .select('id, name, created_at, shopping_items(checked)')
    .eq('household_id', householdId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return data.map((row) => ({
    id: row.id,
    name: row.name,
    createdAt: row.created_at,
    total: row.shopping_items.length,
    checked: row.shopping_items.filter((item) => item.checked).length,
  }))
}

/** Uma lista (null se não existir ou não for da casa). */
export async function getShoppingList(
  id: string,
): Promise<{ id: string; name: string; createdAt: string } | null> {
  const { data, error } = await supabase
    .from('shopping_lists')
    .select('id, name, created_at')
    .eq('id', id)
    .maybeSingle()
  if (error) throw error
  return data && { id: data.id, name: data.name, createdAt: data.created_at }
}

/** Cria a lista (opcionalmente com os itens de outra, desmarcados). Devolve o id. */
export async function createShoppingList(
  householdId: string,
  name: string,
  copyFrom: string | null,
): Promise<string> {
  const { data, error } = await supabase.rpc('create_shopping_list', {
    p_household_id: householdId,
    p_name: name.trim(),
    ...(copyFrom ? { p_copy_from: copyFrom } : {}),
  })
  if (error) throw error
  return data
}

export async function renameShoppingList(id: string, name: string): Promise<void> {
  const { data, error } = await supabase
    .from('shopping_lists')
    .update({ name: name.trim() })
    .eq('id', id)
    .select('id')
  if (error) throw error
  if (data.length === 0) throw new Error('not_found')
}

/** Apaga a lista e os itens dela. */
export async function deleteShoppingList(id: string): Promise<void> {
  const { error } = await supabase.from('shopping_lists').delete().eq('id', id)
  if (error) throw error
}

export async function listShoppingItems(listId: string): Promise<ShoppingItem[]> {
  const { data, error } = await supabase
    .from('shopping_items')
    .select(ITEM_COLUMNS)
    .eq('list_id', listId)
    .order('created_at')
  if (error) throw error
  return data.map(toItem)
}

export async function addShoppingItem(
  householdId: string,
  listId: string,
  input: ItemInput,
): Promise<ShoppingItem> {
  const { data, error } = await supabase
    .from('shopping_items')
    .insert({
      household_id: householdId,
      list_id: listId,
      name: input.name.trim(),
      category: input.category.trim() || DEFAULT_CATEGORY,
      quantity: input.quantity,
      unit: input.unit,
      store: input.store,
    })
    .select(ITEM_COLUMNS)
    .single()
  if (error) throw error
  return toItem(data)
}

export async function updateShoppingItem(id: string, input: ItemInput): Promise<ShoppingItem> {
  const { data, error } = await supabase
    .from('shopping_items')
    .update({
      name: input.name.trim(),
      category: input.category.trim() || DEFAULT_CATEGORY,
      quantity: input.quantity,
      unit: input.unit,
      store: input.store,
    })
    .eq('id', id)
    .select(ITEM_COLUMNS)
  if (error) throw error
  if (data.length === 0) throw new Error('not_found')
  return toItem(data[0]!)
}

/** Põe no carrinho (ou tira). */
export async function setItemChecked(id: string, checked: boolean): Promise<ShoppingItem> {
  const { data, error } = await supabase
    .from('shopping_items')
    .update({ checked, checked_at: checked ? new Date().toISOString() : null })
    .eq('id', id)
    .select(ITEM_COLUMNS)
  if (error) throw error
  if (data.length === 0) throw new Error('not_found')
  return toItem(data[0]!)
}

export async function deleteShoppingItem(id: string): Promise<void> {
  const { error } = await supabase.from('shopping_items').delete().eq('id', id)
  if (error) throw error
}

/** Itens já cadastrados em qualquer lista da casa, o mais recente primeiro (pra sugerir). */
export async function listKnownItems(householdId: string): Promise<KnownItem[]> {
  const { data, error } = await supabase
    .from('shopping_items')
    .select('name, category, unit, quantity, store')
    .eq('household_id', householdId)
    .order('created_at', { ascending: false })
    .limit(1000)
  if (error) throw error
  return data.map((row) => ({
    name: row.name,
    category: row.category,
    unit: isShoppingUnit(row.unit) ? row.unit : 'un',
    quantity: Number(row.quantity),
    store: isShoppingStore(row.store) ? row.store : DEFAULT_STORE,
  }))
}

/**
 * Avisa quando os itens da lista mudam em outro aparelho (ex: a outra pessoa marcou algo no
 * mercado). Apagar não dá pra filtrar por lista no Realtime: vem o id e quem chama confere.
 * Devolve a função que para de ouvir.
 */
export function watchShoppingItems(
  listId: string,
  onChange: (deletedId?: string) => void,
): () => void {
  const channel: RealtimeChannel = supabase
    .channel(`shopping-items-${listId}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'shopping_items', filter: `list_id=eq.${listId}` },
      () => onChange(),
    )
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'shopping_items', filter: `list_id=eq.${listId}` },
      () => onChange(),
    )
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'shopping_items' }, (p) =>
      onChange(typeof p.old?.id === 'string' ? p.old.id : undefined),
    )
    .subscribe()
  return () => {
    void supabase.removeChannel(channel)
  }
}
