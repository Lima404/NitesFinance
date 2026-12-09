import { createClient } from '@supabase/supabase-js'

import type { Database } from '@/types/database'

import { supabasePublishableKey, supabaseUrl } from './env'

if (!supabaseUrl || !supabasePublishableKey) {
  throw new Error(
    'Supabase não configurado: preencha VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY no .env (modelo em .env.example).',
  )
}

export const supabase = createClient<Database>(supabaseUrl, supabasePublishableKey)
