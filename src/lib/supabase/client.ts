import { createClient } from '@supabase/supabase-js'
import type { Database } from './types'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing public Supabase environment variables')
}

// This module is safe for browser use: it contains only the public anon key.
// The service-role client lives in the server-only admin.ts module.
export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey)
