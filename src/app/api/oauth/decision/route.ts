import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { emailAllowed } from '@/lib/mcp/protocol'

// The Allow / Cancel buttons on /oauth/consent post here.
export async function POST(req: NextRequest) {
  const form    = await req.formData()
  const id      = form.get('authorization_id')
  const approve = form.get('decision') === 'approve'
  if (typeof id !== 'string' || !id) return new Response('Missing request', { status: 400 })

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return new Response('Unauthorized', { status: 401 })
  if (approve && !emailAllowed(user.email, process.env.MCP_ALLOWED_EMAILS)) {
    return new Response('This account is not set up to connect an outside assistant.', { status: 403 })
  }

  const { data, error } = approve
    ? await supabase.auth.oauth.approveAuthorization(id, { skipBrowserRedirect: true })
    : await supabase.auth.oauth.denyAuthorization(id, { skipBrowserRedirect: true })
  if (error || !data) {
    return new Response('This request has expired. Go back to your assistant and connect again.', { status: 400 })
  }
  return NextResponse.redirect(data.redirect_url, 303)
}
