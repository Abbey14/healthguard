import { createClient } from '@supabase/supabase-js'

// Supabase configuration - using same credentials as Angular app
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://uzyxzlntgsgcwsxpxbru.supabase.co'
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_H1W5I5zfd7vVdcHO6ic-bw__yQTzeLa'

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    flowType: 'pkce',
    storageKey: 'sb-healthguard-auth-token',
    lockAcquireTimeout: 10000,
  },
})

// Helper types for Supabase queries
export type Json = string | number | boolean | null | { [key: string]: Json } | Json[]

export interface Database {
  public: {
    Tables: {
      health_profiles: { Row: any; Insert: any; Update: any }
      health_scores: { Row: any; Insert: any; Update: any }
      health_insights: { Row: any; Insert: any; Update: any }
      conversations: { Row: any; Insert: any; Update: any }
      messages: { Row: any; Insert: any; Update: any }
    }
    Views: {}
    Functions: {}
    Enums: {}
  }
}
