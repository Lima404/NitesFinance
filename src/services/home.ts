import { isPriority, type HomeInput, type HomeItem } from '@/lib/home'
import { supabase } from '@/lib/supabase'

const COLUMNS = 'id, kind, title, price, quantity, url, priority, done, done_at, created_at'

interface Row {
  id: string
  kind: string
  title: string
  price: number | null
  quantity: number | null
  url: string | null
  priority: string | null
  done: boolean
  done_at: string | null
  created_at: string
}

function toItem(row: Row): HomeItem {
  return {
    id: row.id,
    kind: row.kind === 'purchase' ? 'purchase' : 'task',
    title: row.title,
    price: row.price === null ? null : Number(row.price),
    quantity: row.quantity,
    url: row.url,
    priority: isPriority(row.priority) ? row.priority : null,
    done: row.done,
    doneAt: row.done_at,
    createdAt: row.created_at,
  }
}

function toColumns(input: HomeInput) {
  return {
    kind: input.kind,
    title: input.title.trim(),
    price: input.price,
    quantity: input.quantity,
    url: input.url,
    priority: input.priority,
  }
}

/** Tarefas e compras da casa. */
export async function listHomeItems(householdId: string): Promise<HomeItem[]> {
  const { data, error } = await supabase
    .from('home_items')
    .select(COLUMNS)
    .eq('household_id', householdId)
    .order('created_at')
  if (error) throw error
  return data.map(toItem)
}

export async function addHomeItem(householdId: string, input: HomeInput): Promise<HomeItem> {
  const { data, error } = await supabase
    .from('home_items')
    .insert({ household_id: householdId, ...toColumns(input) })
    .select(COLUMNS)
    .single()
  if (error) throw error
  return toItem(data)
}

export async function updateHomeItem(id: string, input: HomeInput): Promise<HomeItem> {
  const { data, error } = await supabase
    .from('home_items')
    .update(toColumns(input))
    .eq('id', id)
    .select(COLUMNS)
  if (error) throw error
  if (data.length === 0) throw new Error('not_found')
  return toItem(data[0]!)
}

/** Marca como feita / comprada (ou desmarca). */
export async function setHomeItemDone(id: string, done: boolean): Promise<HomeItem> {
  const { data, error } = await supabase
    .from('home_items')
    .update({ done, done_at: done ? new Date().toISOString() : null })
    .eq('id', id)
    .select(COLUMNS)
  if (error) throw error
  if (data.length === 0) throw new Error('not_found')
  return toItem(data[0]!)
}

export async function deleteHomeItem(id: string): Promise<void> {
  const { error } = await supabase.from('home_items').delete().eq('id', id)
  if (error) throw error
}
