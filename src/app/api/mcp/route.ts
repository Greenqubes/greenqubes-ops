import type { NextRequest } from 'next/server'
import { createClient, runAsToken } from '@/lib/supabase/server'
import { executeTool } from '@/lib/ai/tool-runner'
import { handleRpc, emailAllowed } from '@/lib/mcp/protocol'
import type { Role } from '@/lib/supabase/types'

// The door an outside assistant (Muse, Claude) connects to. It signs in as ONE person
// through Supabase's OAuth server and gets the in-app assistant's tools, run as that
// person, so RLS filters every lookup exactly as it does in the app.

export const dynamic = 'force-dynamic'
export const maxDuration = 60

// Tells the assistant where to send the person to sign in.
function signInNeeded(req: NextRequest) {
  const meta = `${req.nextUrl.origin}/.well-known/oauth-protected-resource`
  return new Response('Sign in required', {
    status: 401,
    headers: { 'WWW-Authenticate': `Bearer resource_metadata="${meta}"` },
  })
}

export async function POST(req: NextRequest) {
  const token = /^Bearer\s+(.+)$/i.exec(req.headers.get('authorization') ?? '')?.[1]
  if (!token) return signInNeeded(req)

  return runAsToken(token, async () => {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser(token)
    if (!user) return signInNeeded(req)
    if (!emailAllowed(user.email, process.env.MCP_ALLOWED_EMAILS)) {
      return new Response('This account is not set up to connect an outside assistant.', { status: 403 })
    }

    type Profile = { id: string; role: string; deleted_at: string | null }
    const { data: profile } = await supabase
      .from('users')
      .select('id, role, deleted_at')
      .eq('auth_id', user.id)
      .maybeSingle() as { data: Profile | null; error: unknown }
    if (!profile || profile.deleted_at) return new Response('Not provisioned', { status: 403 })

    let msg: unknown
    try { msg = await req.json() } catch {
      return Response.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, { status: 400 })
    }

    // The REAL role: preview-as lives in a browser cookie and has no meaning here.
    const reply = await handleRpc(msg, (name, args) =>
      executeTool(name, args, { userId: profile.id, role: profile.role as Role, attachments: new Map() }))
    return reply.body === undefined
      ? new Response(null, { status: reply.status })
      : Response.json(reply.body, { status: reply.status })
  })
}

// No server-to-assistant stream is offered; the spec's answer for that is 405.
export function GET() {
  return new Response(null, { status: 405, headers: { Allow: 'POST' } })
}
