// Older assistants look for the sign-in details on the app's own address instead of
// following the pointer to Supabase, so hand them Supabase's answer from here.
export async function GET() {
  const res = await fetch(
    `${process.env.NEXT_PUBLIC_SUPABASE_URL}/.well-known/oauth-authorization-server/auth/v1`,
    { cache: 'no-store' },
  )
  return new Response(res.body, {
    status:  res.status,
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
  })
}
