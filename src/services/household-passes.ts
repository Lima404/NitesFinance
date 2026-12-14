import { cleanEmail, type HouseholdPass } from '@/lib/household-passes'
import { supabase } from '@/lib/supabase'

const COLUMNS = 'id, email, created_at, used_at'

function toPass(row: { id: string; email: string; created_at: string; used_at: string | null }) {
  return { id: row.id, email: row.email, createdAt: row.created_at, usedAt: row.used_at }
}

/** Se quem está logado administra o app (pode liberar casas novas). */
export async function fetchIsAppAdmin(userId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('app_admins')
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw error
  return Boolean(data)
}

export async function listHouseholdPasses(): Promise<HouseholdPass[]> {
  const { data, error } = await supabase
    .from('household_passes')
    .select(COLUMNS)
    .order('created_at')
  if (error) throw error
  return data.map(toPass)
}

/** Libera o e-mail. Erro 'duplicate' se já houver liberação pendente. */
export async function addHouseholdPass(email: string): Promise<HouseholdPass> {
  const { data, error } = await supabase
    .from('household_passes')
    .insert({ email: cleanEmail(email) })
    .select(COLUMNS)
    .single()
  if (error) throw error.code === '23505' ? new Error('duplicate') : error
  return toPass(data)
}

/** Cancela uma liberação ainda não usada. Erro 'not_found' se ela já foi usada. */
export async function deleteHouseholdPass(id: string): Promise<void> {
  const { data, error } = await supabase.from('household_passes').delete().eq('id', id).select('id')
  if (error) throw error
  if (!data.length) throw new Error('not_found')
}
