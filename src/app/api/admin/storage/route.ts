import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { guardAdmin } from '@/lib/auth/guard-admin'
import { listObjects } from '@/lib/storage/r2'
import { chunk, getKeep, setKeep, jobsPastKeep, countDue } from '@/lib/supabase/queries/storage'
import { HEAVY_BYTES, KEEP_OPTIONS, adminMayDelete, isKeepKey, summarise } from '@/lib/utils/storage-rules'

// Admin → Storage (Nic, 2026-12-03): how much is stored, by type; the heavy
// files; and how long completed jobs' files are kept. Sizes come from a live
// listing of the bucket — the files table has no size column.

/** The next nightly clean-up (20:30 UTC = 4:30 AM Singapore). */
function nextRunISO(now: Date): string {
  const run = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 20, 30))
  if (run <= now) run.setUTCDate(run.getUTCDate() + 1)
  return run.toISOString()
}

type FileRow = { id: string; name: string | null; r2_key: string; kind: string; job_id: string | null; ts: string }
type JobRow = { id: string; project_title: string | null; status: string }

export async function GET() {
  if (!(await guardAdmin())) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const svc = createServiceClient()

  const objects = await listObjects()
  const { totalBytes, byType } = summarise(objects)
  const sizeOf = new Map(objects.filter(o => o.size > HEAVY_BYTES).map(o => [o.key, o.size]))

  // Rows for the heavy keys ONLY: one read returns at most 1,000 rows and the
  // files table is past that, so reading it whole would silently drop files.
  const rows: FileRow[] = []
  for (const keys of chunk([...sizeOf.keys()], 200)) {
    const { data, error } = await svc.from('files').select('id, name, r2_key, kind, job_id, ts').in('r2_key', keys)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    rows.push(...(data ?? []) as unknown as FileRow[])
  }
  const jobFiles = rows.filter(r => r.job_id)
  const jobs = new Map<string, JobRow>()
  for (const ids of chunk([...new Set(jobFiles.map(r => r.job_id!))], 200)) {
    const { data, error } = await svc.from('jobs').select('id, project_title, status').in('id', ids)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    for (const j of (data ?? []) as unknown as JobRow[]) jobs.set(j.id, j)
  }

  const heavy = []
  for (const r of jobFiles) {
    const job = jobs.get(r.job_id!)
    let others = 1
    if (r.kind === 'completion' && job?.status === 'completed') {
      const { count } = await svc.from('files').select('id', { count: 'exact', head: true })
        .eq('job_id', r.job_id!).eq('kind', 'completion').neq('id', r.id)
      others = count ?? 0
    }
    heavy.push({
      fileId: r.id, name: r.name ?? r.r2_key.split('/').pop() ?? r.r2_key, bytes: sizeOf.get(r.r2_key) ?? 0,
      jobId: r.job_id!, jobTitle: job?.project_title ?? null, uploadedAt: r.ts,
      deletable: adminMayDelete({ fileKind: r.kind, jobStatus: job?.status ?? null, otherCompletionFiles: others }),
    })
  }
  heavy.sort((a, b) => b.bytes - a.bytes)

  const keep = await getKeep(svc)
  // Counted at the NEXT nightly run: that is when the clean-up happens.
  const due = await countDue(svc, await jobsPastKeep(svc, keep, nextRunISO(new Date())))
  return NextResponse.json({ totalBytes, byType, heavy, keep, options: KEEP_OPTIONS, due })
}

export async function PUT(req: NextRequest) {
  const adminId = await guardAdmin()
  if (!adminId) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const body = await req.json().catch(() => ({})) as { keep?: unknown }
  if (!isKeepKey(body.keep)) return NextResponse.json({ error: 'Unknown keep-for period' }, { status: 400 })
  const svc = createServiceClient()
  await setKeep(svc, body.keep, adminId)
  const due = await countDue(svc, await jobsPastKeep(svc, body.keep, nextRunISO(new Date())))
  return NextResponse.json({ ok: true, keep: body.keep, due })
}
