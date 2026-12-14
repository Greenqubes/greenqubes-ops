import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { createClient as createTokenClient } from '@supabase/supabase-js'
import { AsyncLocalStorage } from 'node:async_hooks'
import { cookies } from 'next/headers'
import type { Database } from './types'

// A request that signs in with a bearer token instead of cookies (the /api/mcp
// connector) wraps its work in runAsToken: inside it, createClient() acts as that
// token's user, so every query written for cookie sessions works unchanged under RLS.
const tokenStore = new AsyncLocalStorage<string>()
export function runAsToken<T>(token: string, fn: () => Promise<T>): Promise<T> {
  return tokenStore.run(token, fn)
}

export async function createClient() {
  const token = tokenStore.getStore()
  if (token) {
    return createTokenClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        global: { headers: { Authorization: `Bearer ${token}` } },
        auth:   { persistSession: false, autoRefreshToken: false },
      },
    ) as unknown as ReturnType<typeof createServerClient<Database>>
  }

  const cookieStore = await cookies()

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            )
          } catch {
            // Called from a Server Component — cookies can't be set, auth refresh
            // handled by middleware instead.
          }
        },
      },
    },
  )
}
