import { createClient } from '@supabase/supabase-js'
import type { Database } from './types'

// Bypasses RLS — use only in server-side routes and cron jobs, never on the client.
// actorId: the signed-in person this write is made for. The job history
// (migration 0075) reads it from the header, since the service key has no user.
export function createServiceClient(actorId?: string) {
  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    actorId ? { global: { headers: { 'x-gq-actor': actorId } } } : undefined,
  )
}
