import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getKeep, jobsPastKeep, cleanJobFiles } from '@/lib/supabase/queries/storage'

// Removes the stored files of jobs COMPLETED longer ago than the admin's
// keep-for period (Admin → Storage; 5 years unless changed — Nic, 2026-12-03).
// Only the files go: the job, its details and its chat text stay. A job that
// is not completed, or has no completion date, is never touched.
//
// Called by Vercel cron daily at 04:30 SGT — see vercel.json.
// Manual run: GET with Authorization: Bearer <CRON_SECRET>
export const maxDuration = 300

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  // Fails CLOSED, unlike the older crons: this one deletes files, so with no
  // secret configured it refuses to run at all rather than run for anyone.
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  const svc = createServiceClient()
  const keep = await getKeep(svc)
  const jobs = await jobsPastKeep(svc, keep, new Date().toISOString())
  let filesDeleted = 0, filesFailed = 0, jobsFailed = 0
  for (const job of jobs) {
    try {
      const res = await cleanJobFiles(svc, job)
      filesDeleted += res.deleted; filesFailed += res.failed
    } catch { jobsFailed++ }
  }
  // Health-tab breadcrumb, same pattern as the other crons.
  await svc.from('events').insert({
    kind: 'job_files_cleanup_cron', actor_id: null, target_id: null, target_table: null,
    payload: { keep, jobs: jobs.length, jobsFailed, filesDeleted, filesFailed }, visibility: [],
  } as never)
  return NextResponse.json({ ok: true, keep, jobs: jobs.length, jobsFailed, filesDeleted, filesFailed })
}
