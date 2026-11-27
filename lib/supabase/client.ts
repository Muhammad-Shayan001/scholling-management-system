import { createBrowserClient } from '@supabase/ssr';

/**
 * Supabase client for use in Client Components and browser-side code.
 *
 * This client:
 * - Uses the anon key (safe to expose to clients)
 * - Respects Row Level Security (RLS) policies
 * - Automatically handles session management via cookies
 *
 * Usage in Client Components:
 *   'use client'
 *   import { createClient } from '@/lib/supabase/client'
 *   const supabase = createClient()
 *
 * @returns Supabase client instance
 */
export function createClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY must be configured.');
  }

  return createBrowserClient(
    supabaseUrl,
    supabaseAnonKey
  );
}
