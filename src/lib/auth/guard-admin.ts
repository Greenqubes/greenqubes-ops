import { createClient } from '@/lib/supabase/server'

/** The admin's own user id, or null. Real role, like every admin route. */
export async function guardAdmin(): Promise<string | null> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data: profile } = await supabase
    .from('users')
    .select('id, role')
    .eq('auth_id', user.id)
    .maybeSingle() as { data: { id: string; role: string } | null; error: unknown }
  return profile?.role === 'admin' ? profile.id : null
}
