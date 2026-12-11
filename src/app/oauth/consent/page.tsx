import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { emailAllowed } from '@/lib/mcp/protocol'
import { Btn } from '@/components/Btn'

// Supabase sends the person here when an outside assistant asks to connect as them.
// shortcut: English only and not in the i18n files, since only people on the
// MCP_ALLOWED_EMAILS list ever see the form; translate if the list opens to the team.
// shortcut: a signed-out visitor is bounced to /login by the middleware and loses this
// request, so they sign in and connect again; carry the link through login if that annoys.

export const dynamic = 'force-dynamic'

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-dvh flex items-center justify-center bg-bg p-4">
      <div className="w-full max-w-sm bg-paper border border-line rounded-[14px] p-6 text-ink">{children}</div>
    </main>
  )
}

export default async function ConsentPage({
  searchParams,
}: { searchParams: Promise<{ authorization_id?: string }> }) {
  const { authorization_id: id } = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!id || !user) {
    return <Shell><p className="text-sm">This link is incomplete. Go back to your assistant and connect again.</p></Shell>
  }
  if (!emailAllowed(user.email, process.env.MCP_ALLOWED_EMAILS)) {
    return <Shell><p className="text-sm">Your account is not set up to connect an outside assistant. Ask an admin.</p></Shell>
  }

  const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(id)
  if (error || !data) {
    return <Shell><p className="text-sm">This request has expired. Go back to your assistant and connect again.</p></Shell>
  }
  // Already approved for this assistant before: straight back to it.
  if (!('authorization_id' in data)) redirect(data.redirect_url)

  return (
    <Shell>
      <h1 className="font-display text-xl mb-3">Connect {data.client.name}?</h1>
      <p className="text-sm text-ink2 mb-2">
        It will be able to look up jobs, the schedule and company knowledge as you
        ({user.email}), and save draft jobs. It sees what you can see.
      </p>
      <p className="text-xs text-muted mb-5 break-all">It will return to: {data.redirect_uri}</p>
      <form method="POST" action="/api/oauth/decision" className="flex gap-2 justify-end">
        <input type="hidden" name="authorization_id" value={id} />
        <Btn type="submit" name="decision" value="deny" variant="secondary">Cancel</Btn>
        <Btn type="submit" name="decision" value="approve" variant="accent">Allow</Btn>
      </form>
    </Shell>
  )
}
