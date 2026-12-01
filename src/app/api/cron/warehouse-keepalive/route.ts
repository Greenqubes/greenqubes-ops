import { NextRequest, NextResponse } from 'next/server'

// Keeps the separate Warehouse Inventory database awake. Supabase pauses a
// free project after about a week with no use, and that app sits idle between
// stock takes (it was found paused on 2026-12-01). One tiny read a day counts
// as use. (Nic, 2026-12-01.)
//
// Both values are public by design: they are built into the warehouse APK.
// The key is the publishable one, and signed-out reads are locked out there,
// so the database itself answers 401 "permission denied" (checked 2026-12-01).
// That refusal comes from the database, which is all this needs: any answer
// below 500 means it was reached and is awake. A paused one gives 5xx or no
// answer at all.
//
// Called by Vercel cron daily at 05:00 SGT — see vercel.json.
// Manual run: GET with Authorization: Bearer <CRON_SECRET>
const WAREHOUSE_URL = 'https://dpukvhbcemxfnwdoxpoc.supabase.co'
const WAREHOUSE_KEY = 'sb_publishable_EVbIvR4w7UWxOVQTmKBPcA_SeO4de2m'

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (secret && req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  try {
    const res = await fetch(`${WAREHOUSE_URL}/rest/v1/profiles?select=id&limit=1`, {
      headers: { apikey: WAREHOUSE_KEY },
      cache: 'no-store',
    })
    const awake = res.status < 500
    if (!awake) console.error('warehouse-keepalive: database answered', res.status)
    return NextResponse.json({ ok: awake, status: res.status }, { status: awake ? 200 : 502 })
  } catch (e) {
    console.error('warehouse-keepalive: could not reach the database', e)
    return NextResponse.json({ ok: false }, { status: 502 })
  }
}
