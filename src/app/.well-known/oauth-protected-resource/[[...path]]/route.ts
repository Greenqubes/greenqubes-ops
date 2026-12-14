import type { NextRequest } from 'next/server'

// Where an outside assistant learns who handles sign-in for /api/mcp (Supabase Auth).
// Catch-all because assistants ask for this at the root or with the door's path added.
export function GET(req: NextRequest) {
  return Response.json(
    {
      resource:                 `${req.nextUrl.origin}/api/mcp`,
      authorization_servers:    [`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1`],
      bearer_methods_supported: ['header'],
    },
    { headers: { 'Access-Control-Allow-Origin': '*' } },
  )
}
